<script setup lang="ts">
import { computed, onMounted, provide, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useDisplay } from 'vuetify'
import { backend } from '../lib/api.js'
import { useEventsStore } from '../stores/events.js'
import { useGroupsStore } from '../stores/groups.js'
import { useAuthStore } from '../stores/auth.js'
import { useNotificationsStore } from '../stores/notifications.js'
import { CAN_HIDE_COURSES, useHiddenCoursesStore } from '../stores/hidden-courses.js'
import { useGroupOverride } from '../lib/group-override.js'
import { groupLabel } from '../lib/group-label.js'
import { nativeWeek, type PlanningOwner } from '../lib/native-planning.js'
import { Duration, type Event, type Teacher } from '../lib/types.js'
import WeekCalendar from '../components/WeekCalendar.vue'
import GroupPickerDialog from '../components/GroupPickerDialog.vue'
import { mondayOfWeek, skipSunday } from '../lib/date.js'
import { LINKED_EVENT } from '../lib/linked-event.js'
import { isPhone, type CalendarViewMode } from '../lib/calendar-view.js'
import { parisDayFromKey } from '@studysuite/shared/time'

const { mobile, width, height } = useDisplay()
// Below this the toolbar's buttons and the day arrows no longer share a row
// (measured with the "N masqués" chip showing), so all but compare fold into a
// menu: compare is the one people kept missing.
// A phone keeps the overflow menu on its side too, where it is wider than 640px.
const compactToolbar = computed(() => width.value < 640 || isPhone(width.value, height.value))
// The overflow menu's view entries; "auto" follows the phone's orientation.
const VIEW_MODES: { value: CalendarViewMode; title: string; subtitle?: string; icon: string }[] = [
    {
        value: 'auto',
        title: 'Automatique',
        subtitle: 'Jour en Portrait, semaine en Paysage',
        icon: 'mdi-phone-rotate-landscape',
    },
    { value: 'day', title: 'Jour', icon: 'mdi-view-day-outline' },
    { value: 'week', title: 'Semaine', icon: 'mdi-view-week-outline' },
]
// Carried onto the changes page so `?group=` survives the jump.
const route = useRoute()
const router = useRouter()
const groups = useGroupsStore()
const override = useGroupOverride()
const auth = useAuthStore()
const pickerOpen = ref(false)

// `?teacher=<id>` shows that teacher's timetable, and wins over `?group=`: it is
// where the teacher dialog's "full planning" button lands. With neither, a
// linked teacher lands on their own. `?group=` is checked as written rather
// than through the override, which only resolves once the groups have loaded:
// a class link would otherwise flash the teacher's own week first.
const teacherId = computed(() => {
    if (typeof route.query.teacher === 'string' && route.query.teacher) return route.query.teacher
    if (route.query.group) return null
    return auth.ownTeacherId
})
/** A teacher on their own timetable: no "you are viewing" banner, and the class picker stays. */
const isOwnTimetable = computed(
    () => teacherId.value !== null && teacherId.value === auth.ownTeacherId,
)
const teacher = ref<Teacher | null>(null)
const teacherNotFound = ref(false)

watch(
    teacherId,
    async (id) => {
        teacher.value = null
        teacherNotFound.value = false
        // The server render has no api to talk to; the client fetches on mount.
        if (!id || import.meta.env.SSR) return
        const res = await backend.api.teachers[':id'].$get({ param: { id }, query: {} })
        const body = await res.json()
        if (id !== teacherId.value) return
        if ('data' in body) teacher.value = body.data
        else teacherNotFound.value = true
    },
    { immediate: true },
)

const clearTeacher = () => {
    const query = { ...route.query }
    delete query.teacher
    void router.push({ path: route.path, query })
}

// A single v-model over the url: picking a group writes `?group=`, clearing it
// (or picking one's own class) removes it.
const pickedGroupIds = computed({
    get: () => override.pickedIds.value,
    set: (ids: string[]) => override.set(ids),
})
const eventsStore = useEventsStore()
const hiddenCourses = useHiddenCoursesStore()
// Hidden courses are the student's own business: a teacher's timetable, or a
// class looked up with `?group=`, is shown whole.
const ownPlanning = computed(() => !teacherId.value && !override.isActive.value)
const hiddenTitles = computed(() => (ownPlanning.value ? hiddenCourses.titles : []))
// The toolbar shows it as a chip, or as a menu entry on a narrow screen.
const hiddenCount = computed(() => (ownPlanning.value ? hiddenCourses.titles.length : 0))
const changesLink = computed(() => ({ path: '/planning/changes', query: route.query }))
provide(CAN_HIDE_COURSES, ownPlanning)
const events = ref<Event[]>([])
// `?date=YYYY-MM-DD` opens on that Paris day and `?event=<id>` opens that
// course's dialog once its week is drawn: where the Android app's course pill
// lands. Both are read once, then dropped from the url (see onMounted) so the
// back button and a reload do not keep jumping there.
const linkedDay =
    typeof route.query.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(route.query.date)
        ? parisDayFromKey(route.query.date)
        : null
const date = ref(skipSunday(linkedDay ?? new Date()))
const linkedEventId = ref(typeof route.query.event === 'string' ? route.query.event : null)
provide(LINKED_EVENT, linkedEventId)
onMounted(() => {
    if (route.query.date === undefined && route.query.event === undefined) return
    const query = { ...route.query }
    delete query.date
    delete query.event
    void router.replace({ path: route.path, query })
})
const loading = ref(false)

/** Whose timetable the Android app may hold, when the page shows the account's own. */
const nativeOwner = computed<PlanningOwner | null>(() => {
    if (teacherId.value) return isOwnTimetable.value ? { teacherId: teacherId.value } : null
    // Any `?group=`, as the override only resolves once the groups have loaded.
    if (route.query.group || !groups.accountGroupId) return null
    return { groupId: groups.accountGroupId }
})
// Until the groups load, a class is asked for without its ancestors: that answer
// misses the promo-wide courses, which the app's copy has.
const groupsLoaded = computed(() => groups.allGroups.length > 0)
let nativeShown = false

// Switching between a teacher and a group, or paging faster than the api
// answers, would otherwise let an older response land last.
let requestId = 0

watch(
    [
        teacherId,
        () => override.groupIds.value,
        date,
        () => hiddenTitles.value.join('\n'),
        groupsLoaded,
    ],
    async (
        [newTeacherId, newGroupIds, newDate, newHidden],
        [oldTeacherId, oldGroupIds, oldDate, oldHidden],
    ) => {
        if (import.meta.env.SSR) return
        // Paging within a week shows the same events; a teacher or group change never does.
        const sameWeek =
            oldDate !== undefined &&
            mondayOfWeek(newDate as Date).getTime() === mondayOfWeek(oldDate as Date).getTime()
        const sameTeacher = newTeacherId === oldTeacherId
        const sameGroups =
            oldGroupIds !== undefined &&
            oldGroupIds.length === newGroupIds.length &&
            newGroupIds.every((id) => oldGroupIds.includes(id))
        const sameHidden = newHidden === oldHidden
        const same = sameWeek && sameTeacher && sameHidden
        // The groups landing matters on its own only to replace the app's copy.
        if (same && (newTeacherId !== null || (sameGroups && !nativeShown))) return

        const token = ++requestId
        if (newTeacherId === null && newGroupIds.length === 0) {
            events.value = []
            loading.value = false
            return
        }
        loading.value = true
        nativeShown = false
        // In the Android app, its own copy first, then the api's answer over it,
        // unless that one failed, is older (the service worker's) or incomplete.
        let answered = false
        const native = nativeOwner.value
            ? nativeWeek(nativeOwner.value, newDate as Date, hiddenTitles.value).then((week) => {
                  if (!week || answered || token !== requestId) return week
                  events.value = week.events
                  nativeShown = true
                  return week
              })
            : null
        try {
            const answer = newTeacherId
                ? await eventsStore.fetchTeacherWeekAnswer(newTeacherId, newDate as Date)
                : await eventsStore.fetchAnswer(
                      newGroupIds as string[],
                      Duration.WEEK,
                      mondayOfWeek(newDate as Date),
                      hiddenTitles.value,
                  )
            const week = await native
            if (token !== requestId) return
            if (week) {
                // As of now: had the groups added ancestors, this request would be outdated.
                const complete = newTeacherId !== null || groupsLoaded.value
                if (!complete || answer.answeredAt === null) return
                if (week.answeredAt !== null && answer.answeredAt < week.answeredAt) return
            }
            answered = true
            nativeShown = false
            events.value = answer.events
        } finally {
            if (token === requestId) loading.value = false
        }
    },
    { immediate: true, deep: true },
)

const notifications = useNotificationsStore()

/**
 * The link to what is on screen, for someone else to open: the teacher, or the
 * groups by the names `?group=` reads. A group link unfurls as the group's day
 * (see lib/seo.ts), which is the point of sharing it rather than the address
 * bar, which for a student's own planning carries no group at all.
 */
const sharePath = computed(() => {
    if (teacherId.value) return `/planning?teacher=${encodeURIComponent(teacherId.value)}`
    const shown = override.isActive.value ? override.matched.value : groups.selectedGroups
    if (shown.length === 0) return null
    return `/planning?group=${encodeURIComponent(shown.map(override.urlName).join(','))}`
})

// Always the clipboard, never navigator.share: desktop browsers have the
// system share sheet too now, and a link to paste is what people want there.
async function copyLink() {
    if (!sharePath.value) return
    // Read on click: the page also renders on a server, which has no window.
    const url = window.location.origin + sharePath.value
    try {
        await navigator.clipboard.writeText(url)
        notifications.success('Lien copié')
    } catch {
        notifications.error('Impossible de copier le lien')
    }
}
</script>

<template>
    <v-container fluid class="pa-4">
        <GroupPickerDialog v-model="pickerOpen" />
        <v-alert
            v-if="teacher && !isOwnTimetable"
            type="info"
            variant="tonal"
            density="compact"
            class="mb-4"
            icon="mdi-account-tie"
        >
            <div class="d-flex align-center ga-2 flex-wrap">
                <span>
                    Vous consultez le planning de
                    <strong>{{ teacher.firstName }} {{ teacher.lastName }}</strong
                    >.
                </span>
                <v-spacer />
                <v-btn size="small" variant="text" @click="clearTeacher()"> Revenir au mien </v-btn>
            </div>
        </v-alert>
        <v-alert
            v-else-if="teacherNotFound"
            type="warning"
            variant="tonal"
            density="compact"
            class="mb-4"
        >
            <div class="d-flex align-center ga-2 flex-wrap">
                <span>Enseignant introuvable.</span>
                <v-spacer />
                <v-btn size="small" variant="text" @click="clearTeacher()"> Revenir au mien </v-btn>
            </div>
        </v-alert>
        <v-alert
            v-else-if="!teacherId && override.isActive.value"
            type="info"
            variant="tonal"
            density="compact"
            class="mb-4"
            icon="mdi-account-switch"
        >
            <div class="d-flex align-center ga-2 flex-wrap">
                <span>
                    Vous consultez le planning de
                    <strong>{{ override.labels.value.join(', ') }}</strong>
                    au lieu du vôtre.
                </span>
                <v-spacer />
                <v-btn size="small" variant="text" @click="override.clear()">
                    Revenir au mien
                </v-btn>
            </div>
        </v-alert>
        <v-alert
            v-else-if="!teacherId && override.unknownNames.value.length > 0"
            type="warning"
            variant="tonal"
            density="compact"
            class="mb-4"
        >
            Groupe introuvable : {{ override.unknownNames.value.join(', ') }}.
        </v-alert>
        <v-alert
            v-else-if="!teacherId && groups.activeGroupIds.length === 0"
            type="info"
            variant="tonal"
            density="compact"
            class="mb-4"
            icon="mdi-account-group"
        >
            <div class="d-flex align-center ga-2 flex-wrap">
                <span>Choisis tes groupes pour voir ton emploi du temps.</span>
                <v-spacer />
                <v-btn size="small" variant="text" @click="pickerOpen = true">
                    Choisir mes groupes
                </v-btn>
            </div>
        </v-alert>
        <WeekCalendar v-model="date" :events="events" :loading="loading" :view-toggle="false">
            <template #prepend>
                <v-autocomplete
                    v-if="!teacherId || isOwnTimetable"
                    v-model="pickedGroupIds"
                    :items="groups.visibleGroups"
                    :item-title="groupLabel"
                    item-value="id"
                    label="Voir le planning de..."
                    multiple
                    chips
                    closable-chips
                    clearable
                    density="compact"
                    variant="outlined"
                    hide-details
                    style="max-width: 350px"
                />
            </template>
            <template #append="{ mode, setMode }">
                <template v-if="!compactToolbar">
                    <v-btn-toggle
                        :model-value="mode"
                        mandatory
                        density="compact"
                        variant="outlined"
                        divided
                        @update:model-value="setMode"
                    >
                        <v-btn value="auto" text="Auto" />
                        <v-btn value="day" text="Jour" />
                        <v-btn value="week" text="Semaine" />
                    </v-btn-toggle>
                    <v-chip
                        v-if="hiddenCount > 0"
                        to="/profile"
                        prepend-icon="mdi-eye-off"
                        variant="tonal"
                        :size="mobile ? 'small' : undefined"
                    >
                        {{ hiddenCount }} masqué{{ hiddenCount > 1 ? 's' : '' }}
                    </v-chip>
                    <v-tooltip v-if="!teacherId" text="Changements récents" location="start">
                        <template #activator="{ props }">
                            <v-btn
                                v-bind="props"
                                variant="tonal"
                                :to="changesLink"
                                icon="mdi-history"
                                :size="mobile ? 'small' : undefined"
                            />
                        </template>
                    </v-tooltip>
                    <v-tooltip text="Copier le lien" location="start">
                        <template #activator="{ props }">
                            <v-btn
                                v-bind="props"
                                variant="tonal"
                                icon="mdi-link-variant"
                                :size="mobile ? 'small' : undefined"
                                :disabled="!sharePath"
                                @click="copyLink"
                            />
                        </template>
                    </v-tooltip>
                </template>
                <!-- Labelled wherever it fits: an icon alone went unnoticed. -->
                <v-tooltip text="Comparer" location="start" :disabled="!compactToolbar">
                    <template #activator="{ props }">
                        <v-btn
                            v-bind="props"
                            variant="tonal"
                            to="/planning/compare"
                            :icon="compactToolbar ? 'mdi-calendar-multiple' : undefined"
                            :prepend-icon="compactToolbar ? undefined : 'mdi-calendar-multiple'"
                            :text="compactToolbar ? undefined : 'Comparer'"
                            :size="mobile ? 'small' : undefined"
                        />
                    </template>
                </v-tooltip>
                <v-menu v-if="compactToolbar" location="bottom end">
                    <template #activator="{ props }">
                        <v-btn
                            v-bind="props"
                            variant="tonal"
                            icon="mdi-dots-vertical"
                            aria-label="Plus d'actions"
                            :size="mobile ? 'small' : undefined"
                        />
                    </template>
                    <v-list density="compact">
                        <v-list-subheader title="Affichage" />
                        <v-list-item
                            v-for="m in VIEW_MODES"
                            :key="m.value"
                            :prepend-icon="m.icon"
                            :title="m.title"
                            :subtitle="m.subtitle"
                            color="primary"
                            :active="mode === m.value"
                            @click="setMode(m.value)"
                        />
                        <v-divider class="my-1" />
                        <v-list-item
                            v-if="!teacherId"
                            :to="changesLink"
                            prepend-icon="mdi-history"
                            title="Changements récents"
                        />
                        <v-list-item
                            prepend-icon="mdi-link-variant"
                            title="Copier le lien"
                            :disabled="!sharePath"
                            @click="copyLink"
                        />
                        <v-list-item
                            v-if="hiddenCount > 0"
                            to="/profile"
                            prepend-icon="mdi-eye-off"
                            :title="`${hiddenCount} cours masqué${hiddenCount > 1 ? 's' : ''}`"
                        />
                    </v-list>
                </v-menu>
            </template>
        </WeekCalendar>
    </v-container>
</template>
