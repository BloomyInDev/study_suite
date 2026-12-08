<script setup lang="ts">
import { API_URL } from '../lib/api-url'
import { authHeaders } from '../lib/auth-headers.js'
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useDisplay } from 'vuetify'
import { useGroupsStore } from '../stores/groups.js'
import { useEventsStore } from '../stores/events.js'
import { useAuthStore } from '../stores/auth.js'
import { useHiddenCoursesStore } from '../stores/hidden-courses.js'
import { addParisDays, mondayOfWeek } from '../lib/date.js'
import type { Event, Assignment } from '../lib/types.js'
import NoGroupsCard from '../components/NoGroupsCard.vue'
import NextEventCard from '../components/NextEventCard.vue'
import NoEventsCard from '../components/NoEventsCard.vue'
import AssignmentCard from '../components/AssignmentCard.vue'
import AssignmentDetailDialog from '../components/AssignmentDetailDialog.vue'
import GroupPickerDialog from '../components/GroupPickerDialog.vue'
import WeekStatsCard from '../components/WeekStatsCard.vue'
import FreeRoomsCard from '../components/FreeRoomsCard.vue'
import CourseProgressCard from '../components/CourseProgressCard.vue'

const groupStore = useGroupsStore()
const eventsStore = useEventsStore()
const auth = useAuthStore()
const hiddenCourses = useHiddenCoursesStore()

const events = ref<Event[]>([])
const assignments = ref<Assignment[]>([])
const loading = ref(true)
const now = ref(new Date())
const pickerOpen = ref(false)
const detailOpen = ref(false)
const viewingAssignment = ref<Assignment | null>(null)
let intervalId: ReturnType<typeof setInterval> | null = null

/** Whether the homework card has anything to ask for: a class, or being a teacher. */
const showAssignments = computed(
    () => auth.isAuthenticated && (auth.isTeacher || groupStore.effectiveGroupIds.length > 0),
)

// Two cards side by side in one row make the row as tall as the taller one,
// leaving a hole under the shorter. So from lg up each column is its own
// stack; below lg it is one column in reading order.
type HomeCard = 'next' | 'assignments' | 'week' | 'progress' | 'rooms'
const { lgAndUp } = useDisplay()
const cardColumns = computed<HomeCard[][]>(() => {
    const shown: Record<HomeCard, boolean> = {
        next: true,
        assignments: showAssignments.value,
        week: groupStore.selectedGroupIds.length > 0,
        progress: groupStore.effectiveGroupIds.length > 0,
        rooms: auth.isAuthenticated,
    }
    const keep = (cards: HomeCard[]) => cards.filter((card) => shown[card])
    if (!lgAndUp.value) return [keep(['next', 'assignments', 'week', 'progress', 'rooms'])]
    return [keep(['next', 'week', 'rooms']), keep(['assignments', 'progress'])].filter(
        (column) => column.length > 0,
    )
})

async function load() {
    loading.value = true
    try {
        // A linked teacher follows their own timetable. The card only looks at
        // this week (endOfWeek), so this week's events are all it needs.
        const teacherId = auth.ownTeacherId
        const promises: Promise<void>[] = [
            (teacherId
                ? eventsStore.fetchTeacherWeekEvents(teacherId, new Date())
                : eventsStore.fetchUpcoming(groupStore.effectiveGroupIds, 10, hiddenCourses.titles)
            ).then((e) => {
                events.value = e ?? []
            }),
        ]
        if (showAssignments.value) {
            const from = new Date()
            const cutoff = new Date(from)
            cutoff.setDate(cutoff.getDate() + 14)
            // The api sorts oldest first, so without `from` the whole backlog
            // of past homework came back ahead of what is still due.
            // A teacher names no group: the api answers with all they may read.
            const params = new URLSearchParams({
                ...(auth.isTeacher ? {} : { groupIds: groupStore.effectiveGroupIds.join(',') }),
                from: from.toISOString(),
                to: cutoff.toISOString(),
            })
            promises.push(
                fetch(`${API_URL}/api/assignments?${params}`, {
                    headers: authHeaders(),
                })
                    .then((r) => (r.ok ? r.json() : { data: [] }))
                    .then((body: { data: Assignment[] }) => {
                        assignments.value = body.data
                    })
                    .catch(() => {}),
            )
        }
        await Promise.all(promises)
    } finally {
        loading.value = false
    }
}

onMounted(() => {
    void load()
    intervalId = setInterval(() => {
        now.value = new Date()
    }, 5_000)
})

onUnmounted(() => {
    if (intervalId) clearInterval(intervalId)
})

/** The api hands back the next events whenever they fall, so out of term the
 *  card happily announced a course a fortnight away as what is coming up. */
const endOfWeek = computed(() => {
    return addParisDays(mondayOfWeek(now.value), 7)
})

const currentOrNextEvent = computed(() => {
    const sorted = [...events.value]
        .filter((e) => e.start < endOfWeek.value)
        .sort((a, b) => a.start.getTime() - b.start.getTime())
    const current = sorted.find((e) => now.value >= e.start && now.value <= e.end)
    if (current) return { event: current, isCurrent: true }
    const next = sorted.find((e) => e.start > now.value)
    if (next) return { event: next, isCurrent: false }
    return null
})

const upcomingAssignments = computed(() =>
    assignments.value.filter((a) => new Date(a.dueDate) >= now.value),
)

/** The homepage lists what is left to do; the homework page shows everything. */
const todoAssignments = computed(() =>
    upcomingAssignments.value.filter((a) => !a.completedByMe).slice(0, 5),
)
const doneCount = computed(() => upcomingAssignments.value.filter((a) => a.completedByMe).length)

// allGroups loads after mount, so the ancestors, and with them the promo's
// events, only join effectiveGroupIds a moment later.
watch(
    () => `${groupStore.effectiveGroupIds.join(',')}|${hiddenCourses.key}|${auth.ownTeacherId}`,
    () => void load(),
)

function openDetail(a: Assignment) {
    viewingAssignment.value = a
    detailOpen.value = true
}

async function toggleDone(a: Assignment, done: boolean) {
    const method = done ? 'POST' : 'DELETE'
    const res = await fetch(`${API_URL}/api/assignments/${a.id}/complete`, {
        method,
        headers: { Authorization: `Bearer ${localStorage.getItem('auth_token')}` },
    })
    if (!res.ok) return
    const body = (await res.json()) as { data: { completedByMe: boolean; completionCount: number } }
    const idx = assignments.value.findIndex((x) => x.id === a.id)
    if (idx >= 0) {
        const updated = { ...assignments.value[idx], ...body.data }
        assignments.value[idx] = updated
        if (viewingAssignment.value?.id === updated.id) viewingAssignment.value = updated
    }
}
</script>

<template>
    <v-container>
        <GroupPickerDialog v-model="pickerOpen" />
        <v-row justify="center">
            <v-col v-for="(column, i) in cardColumns" :key="i" cols="12" md="8" lg="6">
                <div class="d-flex flex-column ga-6">
                    <template v-for="card in column" :key="card">
                        <template v-if="card === 'next'">
                            <v-card v-if="loading" class="text-center pa-8">
                                <v-progress-circular indeterminate color="primary" size="48" />
                            </v-card>
                            <NoGroupsCard
                                v-else-if="!auth.ownTeacherId && !groupStore.activeGroupIds.length"
                                @open-picker="pickerOpen = true"
                            />
                            <NextEventCard
                                v-else-if="currentOrNextEvent"
                                :event="currentOrNextEvent.event"
                                :is-current="currentOrNextEvent.isCurrent"
                                :now="now"
                            />
                            <NoEventsCard v-else />
                        </template>

                        <!-- Shown even with nothing due, so the card can say so. Gated like
                             the fetch (showAssignments): without a group, and not being a
                             teacher, empty means unasked. -->
                        <v-card v-else-if="card === 'assignments'">
                            <v-card-item>
                                <template #prepend>
                                    <v-icon color="primary" size="32">mdi-book-edit</v-icon>
                                </template>
                                <v-card-title>Devoirs à faire</v-card-title>
                                <v-card-subtitle v-if="doneCount > 0">
                                    {{ doneCount }} déjà fait{{ doneCount > 1 ? 's' : '' }}
                                </v-card-subtitle>
                            </v-card-item>
                            <v-card-text
                                v-if="todoAssignments.length === 0"
                                class="text-medium-emphasis d-flex align-center"
                            >
                                <v-icon color="success" class="mr-2"
                                    >mdi-check-circle-outline</v-icon
                                >
                                Rien à faire pour l'instant.
                            </v-card-text>
                            <v-list v-else density="compact">
                                <AssignmentCard
                                    v-for="a in todoAssignments"
                                    :key="a.id"
                                    :assignment="a"
                                    compact
                                    @click="openDetail(a)"
                                    @toggle="toggleDone(a, $event)"
                                />
                            </v-list>
                            <v-card-actions>
                                <v-btn
                                    variant="flat"
                                    color="primary"
                                    to="/homework"
                                    append-icon="mdi-arrow-right"
                                >
                                    Tous les devoirs
                                </v-btn>
                            </v-card-actions>
                        </v-card>

                        <WeekStatsCard v-else-if="card === 'week'" />
                        <CourseProgressCard v-else-if="card === 'progress'" />
                        <FreeRoomsCard v-else-if="card === 'rooms'" />
                    </template>
                </div>
            </v-col>
        </v-row>

        <AssignmentDetailDialog
            v-model="detailOpen"
            :assignment="viewingAssignment"
            @toggle="viewingAssignment && toggleDone(viewingAssignment, $event)"
        />
    </v-container>
</template>
