<script setup lang="ts">
import { computed } from 'vue'
import { useDisplay } from 'vuetify'
import { VBottomSheet, VDialog } from 'vuetify/components'
import {
    mdiAccountOutline,
    mdiClockOutline,
    mdiClose,
    mdiMapMarkerOutline,
    mdiTimerOutline,
    mdiVideoOutline,
} from '@mdi/js'
import { formatDuration, upcomingSessions, type CourseProgress } from '../lib/course-progress.js'
import { dayTileParts, formatDaysUntil, formatLongDay, formatTime } from '../lib/date.js'
import { isOnlineRoom } from '../lib/rooms.js'
import type { Event } from '../lib/types.js'

/**
 * One course of the semester: how far it has gone, its next session in full,
 * then the others. A sheet from the bottom on a phone, a dialog elsewhere.
 */
const props = defineProps<{
    modelValue: boolean
    course: CourseProgress | null
    /** The semester's events, as the progress card loaded them. */
    events: Event[]
}>()
const emit = defineEmits<{ 'update:modelValue': [value: boolean] }>()

const show = computed({
    get: () => props.modelValue,
    set: (v) => emit('update:modelValue', v),
})

const { mobile } = useDisplay()

// Taken again each time the dialog opens, which is when the list is wanted.
const now = computed(() => {
    void props.modelValue
    return new Date()
})
const sessions = computed(() =>
    props.course ? upcomingSessions(props.events, props.course.title, now.value) : [],
)
const next = computed(() => sessions.value[0] ?? null)
const rest = computed(() => sessions.value.slice(1))

const colour = computed(() => props.course?.color ?? 'rgb(var(--v-theme-primary))')
const online = (e: Event) => e.rooms.length > 0 && e.rooms.every((r) => isOnlineRoom(r.name))
const roomLabel = (e: Event) =>
    online(e) ? 'En ligne' : e.rooms.map((r) => r.name).join(', ') || 'Salle non précisée'
const capitalised = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
</script>

<template>
    <component :is="mobile ? VBottomSheet : VDialog" v-model="show" max-width="480" scrollable>
        <v-card v-if="course" class="course-sheet" :style="{ '--c': colour }">
            <div v-if="!mobile" class="stripe" />
            <div class="d-flex justify-space-between align-start ga-3 px-5 pt-4">
                <div>
                    <div class="text-h6">{{ course.title }}</div>
                    <div class="text-body-2 text-medium-emphasis">
                        {{
                            sessions.length === 0
                                ? 'Plus aucune séance ce semestre'
                                : sessions.length === 1
                                  ? '1 séance à venir'
                                  : `${sessions.length} séances à venir`
                        }}
                    </div>
                </div>
                <div class="d-flex align-center ga-1 flex-shrink-0">
                    <span class="score">{{ course.done }}</span>
                    <span class="text-medium-emphasis">/ {{ course.total }}</span>
                    <v-btn
                        :icon="mdiClose"
                        variant="text"
                        size="small"
                        class="ml-1"
                        aria-label="Fermer"
                        @click="show = false"
                    />
                </div>
            </div>
            <div class="px-5 pt-2 pb-1">
                <v-progress-linear
                    :model-value="(course.done / course.total) * 100"
                    :color="colour"
                    bg-color="on-surface"
                    :bg-opacity="0.18"
                    height="8"
                    rounded
                />
            </div>
            <v-card-text class="px-0 pt-2">
                <div v-if="next" class="hero mx-4 mb-2 pa-3">
                    <div class="overline text-medium-emphasis">
                        {{
                            next.start <= now
                                ? 'En cours'
                                : `Prochaine séance · ${formatDaysUntil(next.start, now)}`
                        }}
                    </div>
                    <div class="text-subtitle-1 font-weight-medium mb-1">
                        {{ capitalised(formatLongDay(next.start)) }}
                    </div>
                    <div class="meta text-body-2 text-medium-emphasis">
                        <span>
                            <v-icon size="16">{{ mdiClockOutline }}</v-icon>
                            {{ formatTime(next.start) }} - {{ formatTime(next.end) }}
                        </span>
                        <span>
                            <v-icon size="16">{{ mdiTimerOutline }}</v-icon>
                            {{ formatDuration(next.start, next.end) }}
                        </span>
                        <span>
                            <v-icon size="16">
                                {{ online(next) ? mdiVideoOutline : mdiMapMarkerOutline }}
                            </v-icon>
                            {{ roomLabel(next) }}
                        </span>
                        <span v-if="next.teachers.length > 0">
                            <v-icon size="16">{{ mdiAccountOutline }}</v-icon>
                            {{
                                next.teachers.map((t) => `${t.firstName} ${t.lastName}`).join(', ')
                            }}
                        </span>
                    </div>
                </div>
                <template v-if="rest.length > 0">
                    <div class="overline text-disabled px-5 pt-2">Ensuite</div>
                    <div v-for="e in rest" :key="e.id" class="d-flex align-center ga-4 px-5 py-2">
                        <div class="tile">
                            <small>{{ dayTileParts(e.start).weekday }}</small>
                            <b>{{ dayTileParts(e.start).day }}</b>
                            <small>{{ dayTileParts(e.start).month }}</small>
                        </div>
                        <div>
                            <div class="text-body-2">
                                {{ formatTime(e.start) }} - {{ formatTime(e.end) }}
                                <span class="text-medium-emphasis">
                                    · {{ formatDuration(e.start, e.end) }}
                                </span>
                            </div>
                            <div class="text-caption text-medium-emphasis">
                                <v-icon size="14">
                                    {{ online(e) ? mdiVideoOutline : mdiMapMarkerOutline }}
                                </v-icon>
                                {{ roomLabel(e) }}
                            </div>
                        </div>
                    </div>
                </template>
            </v-card-text>
        </v-card>
    </component>
</template>

<style scoped>
.stripe {
    height: 6px;
    background: var(--c);
}
.score {
    font-size: 1.75rem;
    font-weight: 500;
    line-height: 1;
}
.overline {
    font-size: 0.72rem;
    letter-spacing: 0.08em;
    text-transform: uppercase;
}
.hero {
    border-radius: 10px;
    background: color-mix(in srgb, var(--c) 16%, rgb(var(--v-theme-surface)));
    border: 1px solid color-mix(in srgb, var(--c) 45%, transparent);
}
.meta {
    display: flex;
    flex-wrap: wrap;
    gap: 4px 14px;
}
.tile {
    width: 44px;
    flex-shrink: 0;
    text-align: center;
    border-radius: 8px;
    padding: 4px 0;
    background: rgba(var(--v-theme-on-surface), 0.08);
}
.tile b {
    display: block;
    font-size: 1.1rem;
    line-height: 1.25;
}
.tile small {
    display: block;
    font-size: 0.65rem;
    text-transform: uppercase;
    opacity: 0.7;
}
</style>
