<script setup lang="ts">
import { groupLabel } from '../lib/group-label.js'
import { API_URL } from '../lib/api-url'
import { authFetch } from '../lib/auth-fetch.js'
import { computed, ref, watch } from 'vue'
import { mdiCalendarClock, mdiClose, mdiDelete, mdiSchool, mdiSkipNext } from '@mdi/js'
import { useGroupsStore } from '../stores/groups.js'
import { useNotificationsStore } from '../stores/notifications.js'
import { useEventsStore } from '../stores/events.js'
import type { Assignment, Event } from '../lib/types.js'
import {
    addParisDays,
    formatShortDay,
    formatTime,
    parisDate,
    parisDayStart,
    parisParts,
    parseInstant,
    toDatetimeLocal,
} from '../lib/date.js'
import { PLANNING_TZ } from '@studysuite/shared/time'
import { fetchCourseTitles } from '../lib/course-titles.js'

const props = defineProps<{
    modelValue: boolean
    editing?: Assignment | null
    /** The course a new homework is added from: the form opens on it. */
    fromEvent?: Event | null
}>()
const emit = defineEmits<{
    'update:modelValue': [v: boolean]
    saved: [a: Assignment]
    deleted: [id: string]
}>()

const groups = useGroupsStore()
const notifs = useNotificationsStore()
const eventsStore = useEventsStore()

const show = computed({
    get: () => props.modelValue,
    set: (v) => emit('update:modelValue', v),
})

const saving = ref(false)
const deleting = ref(false)
const confirmDelete = ref(false)
const subjectOptions = ref<string[]>([])

/** How far ahead the course picker looks; a term's worth of timetable. */
const COURSE_WINDOW_DAYS = 60

const dueMode = ref<'date' | 'event'>('date')
const courses = ref<Event[]>([])
const loadingCourses = ref(false)
// Only the newest load may write `courses`: switching group twice in a row
// otherwise lets the slower first answer land last.
let courseLoadToken = 0

const form = ref({
    title: '',
    subject: '',
    description: '',
    dueDate: '',
    studentGroupId: '',
    eventId: null as string | null,
})

const isEditing = computed(() => !!props.editing)
const dialogTitle = computed(() => (isEditing.value ? 'Modifier le devoir' : 'Nouveau devoir'))

watch(
    () => props.modelValue,
    (open) => {
        if (!open) return
        confirmDelete.value = false
        if (props.editing) {
            const d = new Date(props.editing.dueDate)
            dueMode.value = props.editing.event ? 'event' : 'date'
            form.value = {
                title: props.editing.title,
                subject: props.editing.subject ?? '',
                description: props.editing.description ?? '',
                dueDate: toDatetimeLocal(d),
                studentGroupId: props.editing.studentGroup.id,
                eventId: props.editing.event?.id ?? null,
            }
        } else if (props.fromEvent) {
            const course = props.fromEvent
            dueMode.value = 'event'
            form.value = {
                title: '',
                subject: course.title,
                description: '',
                dueDate: toDatetimeLocal(course.start),
                studentGroupId: groupCandidates()[0] ?? '',
                eventId: course.id,
            }
        } else {
            dueMode.value = 'date'
            const defaultGroup = groups.selectedGroups[0]?.id ?? groups.allGroups[0]?.id ?? ''
            const { year, month, day } = parisParts(new Date())
            const tomorrow = parisDate(year, month, day + 1, 23, 59)
            form.value = {
                title: '',
                subject: '',
                description: '',
                dueDate: toDatetimeLocal(tomorrow),
                studentGroupId: defaultGroup,
                eventId: null,
            }
        }
    },
)

/**
 * The groups a homework added from a course should go to, best first. The
 * account's own class when the course is for it (a promo lecture is tagged on
 * the promo, so the class is reached through its ancestors), then the groups
 * the course is tagged with, which is what a teacher wants.
 */
function groupCandidates(): string[] {
    const course = props.fromEvent
    if (!course) return []
    const courseGroups = course.groups.map((g) => g.id)
    const own = groups.activeGroupIds.filter((id) =>
        groups.withAncestors([id]).some((g) => courseGroups.includes(g)),
    )
    return [...own, ...courseGroups]
}

/**
 * The groups this account may add homework to, from the api: every group for
 * an admin or an unlinked teacher, the classes of a linked teacher's courses,
 * a student's class and the groups above it. Null until loaded.
 */
const writable = ref<{ all: boolean; groupIds: string[] } | null>(null)

const groupItems = computed(() => {
    const scope = writable.value
    const allowed = scope?.all
        ? groups.visibleGroups
        : groups.visibleGroups.filter((g) => scope?.groupIds.includes(g.id))
    // An assignment being edited keeps its group listed, even outside the scope.
    // A new one does not: its default comes from the planning's picked groups,
    // which may be a class this account cannot write to.
    const current = props.editing
        ? groups.allGroups.find((g) => g.id === props.editing!.studentGroup.id)
        : undefined
    const list = current && !allowed.includes(current) ? [current, ...allowed] : allowed
    return list.map((g) => ({ title: groupLabel(g), value: g.id }))
})

async function loadWritableGroups() {
    const res = await authFetch(`${API_URL}/api/assignments/groups`)
    if (!res.ok) return
    writable.value = ((await res.json()) as { data: { all: boolean; groupIds: string[] } }).data
    // A new assignment opens on a group the account may actually write to.
    const ids = groupItems.value.map((i) => i.value)
    if (!props.editing && !ids.includes(form.value.studentGroupId) && ids.length > 0) {
        form.value.studentGroupId = groupCandidates().find((id) => ids.includes(id)) ?? ids[0]!
    }
}

watch(
    () => props.modelValue,
    (open) => {
        if (open) void loadWritableGroups()
    },
    { immediate: true },
)

// The picker is only worth loading once it is asked for, but an assignment
// already tied to a course opens on it, so both the mode and the group matter.
watch(
    [() => props.modelValue, dueMode, () => form.value.studentGroupId],
    ([open]) => {
        if (open && dueMode.value === 'event') void loadCourses()
    },
    { immediate: true },
)

// The group's subjects only, reloaded when the group changes. Same
// newest-load-wins guard as the course picker.
let subjectLoadToken = 0
watch(
    [() => props.modelValue, () => form.value.studentGroupId],
    async ([open, groupId]) => {
        if (!open) return
        const token = ++subjectLoadToken
        const titles = await fetchCourseTitles(groupId ? [groupId] : [])
        if (token === subjectLoadToken) subjectOptions.value = titles
    },
    { immediate: true },
)

async function loadCourses() {
    const groupId = form.value.studentGroupId
    const token = ++courseLoadToken
    if (!groupId) {
        courses.value = []
        return
    }
    loadingCourses.value = true
    try {
        const from = parisDayStart()
        const to = addParisDays(from, COURSE_WINDOW_DAYS)
        // A promo-wide lecture is tagged on the parent group, not on the class.
        const list = await eventsStore.fetchRange(groups.withAncestors([groupId]), from, to)

        // An assignment set in a course that has already happened would
        // otherwise open on an id the autocomplete cannot name.
        const linked = form.value.eventId
        if (linked && !list.some((e) => e.id === linked)) {
            const pinned =
                props.fromEvent?.id === linked
                    ? props.fromEvent
                    : await eventsStore.fetchById(linked)
            if (pinned) list.unshift(pinned)
        }

        if (token === courseLoadToken) courses.value = list
    } finally {
        if (token === courseLoadToken) loadingCourses.value = false
    }
}

// The subject's own courses first: once one is picked, its other sessions
// are what the picker is most likely opened for. The sort is stable, so each
// half stays in date order.
const courseItems = computed(() => {
    const subject = form.value.subject.trim()
    const sorted = subject
        ? [...courses.value].sort(
              (a, b) => Number(b.title === subject) - Number(a.title === subject),
          )
        : courses.value
    return sorted.map((e) => ({
        value: e.id,
        title: e.title,
        subtitle: [
            `${formatShortDay(e.start)} · ${formatTime(e.start)} – ${formatTime(e.end)}`,
            e.rooms.map((r) => r.name).join(', '),
        ]
            .filter(Boolean)
            .join(' · '),
    }))
})

/**
 * The session after the picked course: most homework is "pour la prochaine
 * séance", set while sitting in this one. Each click moves one session on.
 */
const nextSession = computed(() => {
    const picked = courses.value.find((e) => e.id === form.value.eventId)
    if (!picked) return null
    return (
        courses.value
            .filter((e) => e.title === picked.title && e.start > picked.start)
            .sort((a, b) => a.start.getTime() - b.start.getTime())[0] ?? null
    )
})

function onCourseSelected(id: string | null) {
    form.value.eventId = id
    const course = courses.value.find((e) => e.id === id)
    if (!course) return
    form.value.dueDate = toDatetimeLocal(course.start)
    if (!form.value.subject.trim()) form.value.subject = course.title
}

// A due date typed by hand is no longer "at that course".
watch(dueMode, (mode) => {
    if (mode === 'date') form.value.eventId = null
})

/** The chosen course's start, as a real instant, for the picker's hint. */
function formatDueAbsolute(datetimeLocal: string) {
    const due = parseInstant(datetimeLocal)
    if (!due) return ''
    return due.toLocaleString('fr-FR', {
        dateStyle: 'full',
        timeStyle: 'short',
        timeZone: PLANNING_TZ,
    })
}

async function save() {
    if (!form.value.title.trim() || !form.value.dueDate || !form.value.studentGroupId) return
    if (dueMode.value === 'event' && !form.value.eventId) return
    saving.value = true
    try {
        const due = parseInstant(form.value.dueDate)
        if (!due) throw new Error('invalid due date')
        const payload = {
            title: form.value.title.trim(),
            subject: form.value.subject.trim() || undefined,
            description: form.value.description || undefined,
            dueDate: due.toISOString(),
            studentGroupId: form.value.studentGroupId,
            // `null` clears the link on an edit; the create schema takes no
            // null, so a new assignment simply omits it.
            eventId: form.value.eventId ?? (isEditing.value ? null : undefined),
        }
        const url = isEditing.value
            ? `${API_URL}/api/assignments/${props.editing!.id}`
            : `${API_URL}/api/assignments`
        const res = await authFetch(url, {
            method: isEditing.value ? 'PATCH' : 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
        })
        if (!res.ok) throw new Error('save failed')
        const body = (await res.json()) as { data: Assignment }
        emit('saved', body.data)
        show.value = false
        notifs.success(isEditing.value ? 'Devoir mis à jour' : 'Devoir créé')
    } catch {
        notifs.error('Erreur lors de la sauvegarde')
    } finally {
        saving.value = false
    }
}

async function deleteAssignment() {
    if (!props.editing) return
    deleting.value = true
    try {
        const res = await authFetch(`${API_URL}/api/assignments/${props.editing.id}`, {
            method: 'DELETE',
        })
        if (!res.ok) throw new Error('delete failed')
        emit('deleted', props.editing.id)
        show.value = false
        notifs.success('Devoir supprimé')
    } catch {
        notifs.error('Erreur lors de la suppression')
    } finally {
        deleting.value = false
        confirmDelete.value = false
    }
}
</script>

<template>
    <v-dialog v-model="show" max-width="560" scrollable>
        <v-card>
            <v-card-title class="pt-4 px-4 d-flex align-center">
                {{ dialogTitle }}
                <v-spacer />
                <v-btn :icon="mdiClose" variant="text" size="small" @click="show = false" />
            </v-card-title>

            <v-card-text class="pa-4">
                <v-row dense>
                    <v-col cols="12">
                        <v-text-field
                            v-model="form.title"
                            label="Titre *"
                            variant="outlined"
                            density="compact"
                            hide-details="auto"
                        />
                    </v-col>

                    <v-col cols="12" sm="6">
                        <v-autocomplete
                            v-model="form.subject"
                            label="Matière"
                            variant="outlined"
                            density="compact"
                            hide-details
                            clearable
                            :items="subjectOptions"
                        />
                    </v-col>

                    <v-col cols="12" sm="6">
                        <v-select
                            v-model="form.studentGroupId"
                            label="Groupe *"
                            variant="outlined"
                            density="compact"
                            hide-details
                            :disabled="groupItems.length <= 1"
                            :items="groupItems"
                        />
                    </v-col>

                    <v-col cols="12" sm="6" class="d-flex align-center">
                        <v-btn-toggle
                            v-model="dueMode"
                            mandatory
                            density="compact"
                            variant="outlined"
                            divided
                        >
                            <v-btn value="date" size="small" :prepend-icon="mdiCalendarClock">
                                Date
                            </v-btn>
                            <v-btn value="event" size="small" :prepend-icon="mdiSchool">
                                Cours
                            </v-btn>
                        </v-btn-toggle>
                    </v-col>

                    <v-col v-if="dueMode === 'date'" cols="12" sm="6">
                        <v-text-field
                            v-model="form.dueDate"
                            label="Date limite *"
                            type="datetime-local"
                            variant="outlined"
                            density="compact"
                            hide-details
                        />
                    </v-col>

                    <v-col v-else cols="12" sm="6">
                        <v-autocomplete
                            :model-value="form.eventId"
                            label="Pour le cours *"
                            variant="outlined"
                            density="compact"
                            clearable
                            item-props
                            :items="courseItems"
                            :loading="loadingCourses"
                            :no-data-text="
                                loadingCourses ? 'Chargement…' : 'Aucun cours dans les 60 jours'
                            "
                            :hint="
                                form.eventId ? `Rendu le ${formatDueAbsolute(form.dueDate)}` : ''
                            "
                            persistent-hint
                            @update:model-value="onCourseSelected"
                        />
                    </v-col>

                    <v-col v-if="dueMode === 'event' && nextSession" cols="12">
                        <v-chip
                            variant="outlined"
                            size="small"
                            :prepend-icon="mdiSkipNext"
                            @click="onCourseSelected(nextSession.id)"
                        >
                            Pour la séance suivante · {{ formatShortDay(nextSession.start) }}
                            {{ formatTime(nextSession.start) }}
                        </v-chip>
                    </v-col>

                    <v-col cols="12">
                        <v-textarea
                            v-model="form.description"
                            label="Description (Markdown)"
                            variant="outlined"
                            density="compact"
                            rows="5"
                            hide-details
                            no-resize
                            placeholder="Décrivez le devoir…"
                        />
                    </v-col>
                </v-row>
            </v-card-text>

            <v-card-actions class="px-4 pb-4">
                <template v-if="isEditing">
                    <v-btn
                        v-if="!confirmDelete"
                        color="error"
                        variant="text"
                        size="small"
                        :prepend-icon="mdiDelete"
                        @click="confirmDelete = true"
                    >
                        Supprimer
                    </v-btn>
                    <template v-else>
                        <span class="text-caption text-error mr-2">Confirmer ?</span>
                        <v-btn
                            color="error"
                            variant="tonal"
                            size="small"
                            :loading="deleting"
                            @click="deleteAssignment"
                        >
                            Oui
                        </v-btn>
                        <v-btn variant="text" size="small" @click="confirmDelete = false"
                            >Non</v-btn
                        >
                    </template>
                </template>
                <v-spacer />
                <v-btn variant="text" @click="show = false">Annuler</v-btn>
                <v-btn
                    color="primary"
                    variant="tonal"
                    :loading="saving"
                    :disabled="
                        !form.title.trim() ||
                        !form.dueDate ||
                        !form.studentGroupId ||
                        (dueMode === 'event' && !form.eventId)
                    "
                    @click="save"
                >
                    Enregistrer
                </v-btn>
            </v-card-actions>
        </v-card>
    </v-dialog>
</template>
