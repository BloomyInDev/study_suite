<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { courseProgress, semesterWindow } from '../lib/course-progress.js'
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

// The course whose upcoming sessions are listed, kept while the dialog closes
// so its title does not vanish mid-transition.
const openedTitle = ref<string | null>(null)
const dialogOpen = ref(false)
function openSessions(title: string) {
    openedTitle.value = title
    dialogOpen.value = true
}
</script>

<template>
    <v-card>
        <v-card-item>
            <template #prepend>
                <v-icon color="primary" size="32">mdi-progress-check</v-icon>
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
                <div
                    v-for="c in courses"
                    :key="c.title"
                    class="course mb-1"
                    :class="{ 'text-medium-emphasis': c.done >= c.total }"
                    role="button"
                    tabindex="0"
                    :aria-label="`Prochaines séances de ${c.title}`"
                    @click="openSessions(c.title)"
                    @keydown.enter.prevent="openSessions(c.title)"
                    @keydown.space.prevent="openSessions(c.title)"
                >
                    <div class="d-flex justify-space-between text-body-2 mb-1 ga-2">
                        <span class="text-truncate">{{ c.title }}</span>
                        <span class="flex-shrink-0 d-flex align-center ga-1">
                            <v-icon v-if="c.done >= c.total" size="16" color="success">
                                mdi-check
                            </v-icon>
                            {{ c.done }} / {{ c.total }}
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
            </div>
        </v-card-text>
        <CourseSessionsDialog v-model="dialogOpen" :title="openedTitle" :events="events" />
    </v-card>
</template>

<style scoped>
.progress-list {
    max-height: 360px;
    overflow-y: auto;
    padding-right: 4px;
}

/* The row is the button: padding inside so the hover tint frames it, the
   margin it replaces keeping the list's rhythm. */
.course {
    cursor: pointer;
    padding: 4px 6px;
    margin-left: -6px;
    margin-right: -6px;
    border-radius: 6px;
}
.course:hover,
.course:focus-visible {
    background: rgba(var(--v-theme-on-surface), 0.06);
    outline: none;
}
</style>
