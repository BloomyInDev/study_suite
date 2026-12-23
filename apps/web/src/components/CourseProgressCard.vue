<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { mdiCheck, mdiChevronDown, mdiChevronUp, mdiProgressCheck } from '@mdi/js'
import {
    courseProgress,
    formatDuration,
    semesterWindow,
    upcomingSessions,
    type CourseProgress,
} from '../lib/course-progress.js'
import { formatShortDay, formatTime } from '../lib/date.js'
import { isOnlineRoom } from '../lib/rooms.js'
import type { Event } from '../lib/types.js'
import { useConnectionStore } from '../stores/connection.js'
import { useEventsStore } from '../stores/events.js'
import { useGroupsStore } from '../stores/groups.js'
import { useHiddenCoursesStore } from '../stores/hidden-courses.js'
import CourseSessionsDialog from './CourseSessionsDialog.vue'

/** How many sessions of each course of the semester are behind the student. */
const eventsStore = useEventsStore()
const groups = useGroupsStore()
const hiddenCourses = useHiddenCoursesStore()
const connection = useConnectionStore()

const events = ref<Event[]>([])
const loading = ref(true)
const failed = ref(false)
let token = 0

// The hierarchy arrives after mount, and the ancestors carry the promo-wide
// courses, so reload when they join in.
watch(
    () => `${groups.effectiveGroupIds.join(',')}|${connection.retries}`,
    async () => {
        if (import.meta.env.SSR) return
        const ids = groups.effectiveGroupIds
        if (ids.length === 0) return
        const mine = ++token
        loading.value = true
        try {
            const { from, to } = semesterWindow(new Date())
            const fetched = await eventsStore.fetchRange(ids, from, to)
            if (mine !== token) return
            events.value = fetched
            failed.value = false
        } catch {
            if (mine === token) failed.value = true
        } finally {
            if (mine === token) loading.value = false
        }
    },
    { immediate: true },
)

const courses = computed(() => courseProgress(events.value, new Date(), hiddenCourses.titles))

// One course unfolds at a time, showing its next few sessions; the rest is
// in the dialog.
const PREVIEW = 3
const unfolded = ref<string | null>(null)
const toggle = (title: string) => {
    unfolded.value = unfolded.value === title ? null : title
}
const upcoming = computed(() =>
    unfolded.value ? upcomingSessions(events.value, unfolded.value, new Date()) : [],
)
const roomLabel = (e: Event) =>
    e.rooms.length > 0 && e.rooms.every((r) => isOnlineRoom(r.name))
        ? 'En ligne'
        : e.rooms.map((r) => r.name).join(', ')

// Kept while the dialog closes, so its content does not vanish mid-transition.
const detailed = ref<CourseProgress | null>(null)
const dialogOpen = ref(false)
function openDetail(c: CourseProgress) {
    detailed.value = c
    dialogOpen.value = true
}
</script>

<template>
    <v-card>
        <v-card-item>
            <template #prepend>
                <v-icon color="primary" size="32">{{ mdiProgressCheck }}</v-icon>
            </template>
            <v-card-title>Avancement</v-card-title>
            <v-card-subtitle>Séances passées, selon le planning publié</v-card-subtitle>
        </v-card-item>
        <v-card-text>
            <v-progress-linear v-if="loading" indeterminate color="primary" />
            <p v-else-if="failed && courses.length === 0" class="text-medium-emphasis">
                Indisponible {{ connection.online ? "pour l'instant" : 'hors ligne' }}.
            </p>
            <p v-else-if="courses.length === 0" class="text-medium-emphasis">
                Aucun cours ce semestre.
            </p>
            <div v-else class="progress-list">
                <div v-for="c in courses" :key="c.title" class="mb-3">
                    <div
                        class="course-head"
                        :class="{ 'text-medium-emphasis': c.done >= c.total }"
                        role="button"
                        tabindex="0"
                        :aria-expanded="unfolded === c.title"
                        @click="toggle(c.title)"
                        @keydown.enter.prevent="toggle(c.title)"
                        @keydown.space.prevent="toggle(c.title)"
                    >
                        <div class="d-flex justify-space-between text-body-2 mb-1 ga-2">
                            <span class="text-truncate">{{ c.title }}</span>
                            <span class="flex-shrink-0 d-flex align-center ga-1">
                                <v-icon v-if="c.done >= c.total" size="16" color="success">
                                    {{ mdiCheck }}
                                </v-icon>
                                {{ c.done }} / {{ c.total }}
                                <v-icon size="18" class="text-disabled">
                                    {{ unfolded === c.title ? mdiChevronUp : mdiChevronDown }}
                                </v-icon>
                            </span>
                        </div>
                        <!-- The planning's own colour, a pastel: a thicker bar on a
                             darker track keeps the filled part visible on white. -->
                        <v-progress-linear
                            :model-value="(c.done / c.total) * 100"
                            :color="c.color ?? 'primary'"
                            bg-color="on-surface"
                            :bg-opacity="0.18"
                            height="8"
                            rounded
                        />
                    </div>
                    <v-expand-transition>
                        <div
                            v-if="unfolded === c.title"
                            class="sessions mt-2"
                            :style="{ '--c': c.color ?? 'rgb(var(--v-theme-primary))' }"
                        >
                            <p
                                v-if="upcoming.length === 0"
                                class="text-body-2 text-medium-emphasis"
                            >
                                Plus aucune séance ce semestre.
                            </p>
                            <div
                                v-for="e in upcoming.slice(0, PREVIEW)"
                                :key="e.id"
                                class="session text-body-2"
                            >
                                <span>{{ formatShortDay(e.start) }}</span>
                                <span
                                    >{{ formatTime(e.start) }} ·
                                    {{ formatDuration(e.start, e.end) }}</span
                                >
                                <span class="text-medium-emphasis text-right text-truncate">
                                    {{ roomLabel(e) }}
                                </span>
                            </div>
                            <v-btn
                                variant="text"
                                color="primary"
                                size="small"
                                class="px-1 mt-1"
                                @click="openDetail(c)"
                            >
                                {{
                                    upcoming.length > PREVIEW
                                        ? `+ ${upcoming.length - PREVIEW} autres séances`
                                        : 'Détail'
                                }}
                            </v-btn>
                        </div>
                    </v-expand-transition>
                </div>
            </div>
        </v-card-text>
        <CourseSessionsDialog v-model="dialogOpen" :course="detailed" :events="events" />
    </v-card>
</template>

<style scoped>
.progress-list {
    max-height: 360px;
    overflow-y: auto;
    padding-right: 4px;
}
.course-head {
    cursor: pointer;
}
.course-head:focus-visible {
    outline: 2px solid rgb(var(--v-theme-primary));
    outline-offset: 2px;
    border-radius: 4px;
}
.sessions {
    border-left: 3px solid var(--c);
    padding-left: 10px;
}
.session {
    display: grid;
    grid-template-columns: 6.5em 7em 1fr;
    gap: 6px;
    padding: 2px 0;
}
.session > span:first-child::first-letter {
    text-transform: uppercase;
}
</style>
