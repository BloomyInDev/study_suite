<script setup lang="ts">
import { groupLabel } from '../lib/group-label.js'
import { computed, inject, ref, watch } from 'vue'
import type { Event } from '../lib/types.js'
import { formatTime } from '../lib/date.js'
import { scrapedColor, textOn } from '@studysuite/shared/color'
import { mdiBookCheck, mdiBookEdit } from '@mdi/js'
import EventDetailsDialog from './EventDetailsDialog.vue'
import { LINKED_EVENT } from '../lib/linked-event.js'
import { useAssignmentsStore } from '../stores/assignments.js'

const props = defineProps<{ event: { color?: string; name?: string; full?: Event } }>()

const eventFull = computed<Event>(() => props.event.full!)

// Opened from the planning's `?event=`: the first card with that id takes it.
const linkedEvent = inject(LINKED_EVENT, ref(null))
const dialogOpen = ref(false)
watch(
    () => linkedEvent.value !== null && linkedEvent.value === eventFull.value.id,
    (linked) => {
        if (!linked) return
        dialogOpen.value = true
        linkedEvent.value = null
    },
    { immediate: true },
)

const assignments = useAssignmentsStore()
/** The account's homework due at this course, for the badge. */
const homework = computed(() => assignments.forEvent(eventFull.value.id))
const homeworkDone = computed(() => homework.value.every((a) => a.completedByMe))

// The comparison view hands out a theme name per group on purpose; only a
// scraped `#rrggbb` bypasses Vuetify's palette.
const custom = computed(() => scrapedColor(props.event.color))
const customStyle = computed(() =>
    custom.value ? { backgroundColor: custom.value, color: textOn(custom.value) } : undefined,
)
</script>

<template>
    <EventDetailsDialog v-model:open="dialogOpen" :event="eventFull">
        <template #activator="{ props: aProps }">
            <v-card
                v-bind="aProps"
                :color="custom ? undefined : props.event.color"
                :style="customStyle"
                variant="flat"
                class="fill-height event-card"
                link
            >
                <v-card-text class="pa-1">
                    <div class="text-caption font-weight-bold d-flex align-center">
                        <span class="event-line flex-grow-1">
                            {{ formatTime(eventFull.start) }} - {{ formatTime(eventFull.end) }}
                        </span>
                        <span
                            v-if="homework.length > 0"
                            class="homework-badge"
                            :title="`${homework.length} devoir${homework.length > 1 ? 's' : ''} pour ce cours`"
                        >
                            <v-icon size="12">{{
                                homeworkDone ? mdiBookCheck : mdiBookEdit
                            }}</v-icon>
                            {{ homework.length }}
                        </span>
                    </div>
                    <div class="text-body-2 event-line">{{ props.event.name }}</div>
                    <div class="text-caption event-line event-detail event-detail-1">
                        {{
                            eventFull.teachers.map((t) => `${t.firstName} ${t.lastName}`).join(', ')
                        }}
                    </div>
                    <div class="text-caption event-line event-detail event-detail-2">
                        {{ eventFull.rooms.map((r) => r.name).join(', ') }}
                    </div>
                    <div class="text-caption event-line event-detail event-detail-3">
                        {{ eventFull.groups.map(groupLabel).join(', ') || 'Aucun groupe' }}
                    </div>
                </v-card-text>
            </v-card>
        </template>
    </EventDetailsDialog>
</template>

<style scoped>
.event-card {
    overflow: hidden;
}

.homework-badge {
    display: inline-flex;
    align-items: center;
    gap: 1px;
    flex-shrink: 0;
    margin-left: 2px;
    padding: 0 4px;
    border-radius: 999px;
    /* Over the course's own colour, whatever it is: darken it, keep its text colour. */
    background: rgba(0, 0, 0, 0.18);
}

.event-line {
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
}

/* A short event has room for the time and title but not the rest, and half a
 * clipped line reads as a rendering glitch. Drop each detail line until the
 * card is tall enough to show it whole; the details dialog has the full text.
 * Without container query support every line stays, as it did before. */
@supports (container-type: size) {
    .event-card {
        container-type: size;
    }

    .event-detail {
        display: none;
    }

    @container (min-height: 72px) {
        .event-detail-1 {
            display: block;
        }
    }

    @container (min-height: 92px) {
        .event-detail-2 {
            display: block;
        }
    }

    @container (min-height: 112px) {
        .event-detail-3 {
            display: block;
        }
    }
}
</style>
