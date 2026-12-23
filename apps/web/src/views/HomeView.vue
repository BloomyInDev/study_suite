<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { useDisplay } from 'vuetify'
import { mdiArrowRight, mdiBookEdit, mdiCheckCircleOutline } from '@mdi/js'
import { useGroupsStore } from '../stores/groups.js'
import { useAuthStore } from '../stores/auth.js'
import { useHiddenCoursesStore } from '../stores/hidden-courses.js'
import { useAssignmentsStore } from '../stores/assignments.js'
import { useConnectionStore } from '../stores/connection.js'
import { useWeek } from '../lib/use-week.js'
import NoGroupsCard from '../components/NoGroupsCard.vue'
import NextEventCard from '../components/NextEventCard.vue'
import NoEventsCard from '../components/NoEventsCard.vue'
import AssignmentCard from '../components/AssignmentCard.vue'
import GroupPickerDialog from '../components/GroupPickerDialog.vue'
import WeekStatsCard from '../components/WeekStatsCard.vue'
import FreeRoomsCard from '../components/FreeRoomsCard.vue'
import CourseProgressCard from '../components/CourseProgressCard.vue'

const groupStore = useGroupsStore()
const auth = useAuthStore()
const hiddenCourses = useHiddenCoursesStore()
const assignmentsStore = useAssignmentsStore()
const connection = useConnectionStore()

const now = ref(new Date())
const pickerOpen = ref(false)
let intervalId: ReturnType<typeof setInterval> | null = null

/** Whether the homework card has anything to show: a class, or being a teacher. */
const showAssignments = computed(() => assignmentsStore.available)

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

// A linked teacher follows their own timetable. The card only announces this
// week's courses, so the week is all it needs.
const { week } = useWeek({
    teacherId: () => auth.ownTeacherId,
    groupIds: () => groupStore.effectiveGroupIds,
    date: () => now.value,
    hiddenTitles: () => (auth.ownTeacherId ? [] : hiddenCourses.titles),
    owner: () => {
        if (auth.ownTeacherId) return { teacherId: auth.ownTeacherId }
        return groupStore.accountGroupId ? { groupId: groupStore.accountGroupId } : null
    },
})

onMounted(() => {
    intervalId = setInterval(() => {
        now.value = new Date()
    }, 5_000)
})

onUnmounted(() => {
    if (intervalId) clearInterval(intervalId)
})

const currentOrNextEvent = computed(() => {
    const sorted = [...(week.value?.events ?? [])].sort(
        (a, b) => a.start.getTime() - b.start.getTime(),
    )
    const current = sorted.find((e) => now.value >= e.start && now.value <= e.end)
    if (current) return { event: current, isCurrent: true }
    const next = sorted.find((e) => e.start > now.value)
    if (next) return { event: next, isCurrent: false }
    return null
})

/** The next two weeks: further out is for the homework page. */
const HOME_HOMEWORK_DAYS = 14

const upcomingAssignments = computed(() => {
    const cutoff = now.value.getTime() + HOME_HOMEWORK_DAYS * 86_400_000
    return assignmentsStore.items.filter((a) => {
        const due = new Date(a.dueDate).getTime()
        return due >= now.value.getTime() && due <= cutoff
    })
})

/** The homepage lists what is left to do; the homework page shows everything. */
const todoAssignments = computed(() =>
    upcomingAssignments.value.filter((a) => !a.completedByMe).slice(0, 5),
)
const doneCount = computed(() => upcomingAssignments.value.filter((a) => a.completedByMe).length)
</script>

<template>
    <v-container>
        <GroupPickerDialog v-model="pickerOpen" />
        <v-row justify="center">
            <v-col v-for="(column, i) in cardColumns" :key="i" cols="12" md="8" lg="6">
                <div class="d-flex flex-column ga-6">
                    <template v-for="card in column" :key="card">
                        <template v-if="card === 'next'">
                            <v-card v-if="!week" class="text-center pa-8">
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
                                :homework="assignmentsStore.forEvent(currentOrNextEvent.event.id)"
                                @open="assignmentsStore.openDetail"
                            />
                            <v-card
                                v-else-if="week.stale && week.answeredAt === null"
                                class="pa-6 text-center text-medium-emphasis"
                            >
                                Planning indisponible
                                {{ connection.online ? "pour l'instant" : 'hors ligne' }}.
                            </v-card>
                            <NoEventsCard v-else />
                        </template>

                        <!-- Shown even with nothing due, so the card can say so. Gated like
                             the fetch (showAssignments): without a group, and not being a
                             teacher, empty means unasked. -->
                        <v-card v-else-if="card === 'assignments'">
                            <v-card-item>
                                <template #prepend>
                                    <v-icon color="primary" size="32">{{ mdiBookEdit }}</v-icon>
                                </template>
                                <v-card-title>Devoirs à faire</v-card-title>
                                <v-card-subtitle v-if="doneCount > 0">
                                    {{ doneCount }} déjà fait{{ doneCount > 1 ? 's' : '' }}
                                </v-card-subtitle>
                            </v-card-item>
                            <v-progress-linear
                                v-if="assignmentsStore.loading && todoAssignments.length === 0"
                                indeterminate
                                color="primary"
                            />
                            <v-card-text
                                v-else-if="assignmentsStore.unavailable"
                                class="text-medium-emphasis"
                            >
                                {{
                                    connection.online
                                        ? "Indisponibles pour l'instant."
                                        : 'Indisponibles hors ligne.'
                                }}
                            </v-card-text>
                            <v-card-text
                                v-else-if="todoAssignments.length === 0"
                                class="text-medium-emphasis d-flex align-center"
                            >
                                <v-icon color="success" class="mr-2">{{
                                    mdiCheckCircleOutline
                                }}</v-icon>
                                Rien à faire pour l'instant.
                            </v-card-text>
                            <v-list v-else density="compact">
                                <AssignmentCard
                                    v-for="a in todoAssignments"
                                    :key="a.id"
                                    :assignment="a"
                                    compact
                                    @click="assignmentsStore.openDetail(a)"
                                    @toggle="assignmentsStore.toggleDone(a, $event)"
                                />
                            </v-list>
                            <v-card-actions>
                                <v-btn
                                    variant="flat"
                                    color="primary"
                                    to="/homework"
                                    :append-icon="mdiArrowRight"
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
    </v-container>
</template>
