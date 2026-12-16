<script setup lang="ts">
import { computed } from 'vue'
import { formatDuration, upcomingSessions } from '../lib/course-progress.js'
import { formatShortDay, formatTime } from '../lib/date.js'
import { isOnlineRoom } from '../lib/rooms.js'
import type { Event } from '../lib/types.js'

/** The sessions of one course still ahead this semester, opened from the progress card. */
const props = defineProps<{
    modelValue: boolean
    title: string | null
    /** The semester's events, as the progress card loaded them. */
    events: Event[]
}>()
const emit = defineEmits<{ 'update:modelValue': [value: boolean] }>()

const show = computed({
    get: () => props.modelValue,
    set: (v) => emit('update:modelValue', v),
})

// Read when the dialog opens, which is when the list is wanted.
const sessions = computed(() =>
    props.modelValue && props.title ? upcomingSessions(props.events, props.title, new Date()) : [],
)

const ongoing = (e: Event) => e.start <= new Date()
const online = (e: Event) => e.rooms.length > 0 && e.rooms.every((r) => isOnlineRoom(r.name))
</script>

<template>
    <v-dialog v-model="show" max-width="520" scrollable>
        <v-card>
            <v-card-item>
                <v-card-title class="text-wrap">{{ title }}</v-card-title>
                <v-card-subtitle>
                    {{
                        sessions.length === 0
                            ? 'Plus aucune séance ce semestre'
                            : sessions.length === 1
                              ? '1 séance à venir'
                              : `${sessions.length} séances à venir`
                    }}
                </v-card-subtitle>
                <template #append>
                    <v-btn icon="mdi-close" variant="text" size="small" @click="show = false" />
                </template>
            </v-card-item>
            <v-list v-if="sessions.length > 0" density="compact" class="pt-0">
                <v-list-item v-for="e in sessions" :key="e.id">
                    <template #prepend>
                        <v-icon :icon="online(e) ? 'mdi-video-outline' : 'mdi-calendar-blank'" />
                    </template>
                    <v-list-item-title class="d-flex align-center ga-2">
                        <span class="text-capitalize">{{ formatShortDay(e.start) }}</span>
                        <v-chip v-if="ongoing(e)" size="x-small" color="primary" label>
                            En cours
                        </v-chip>
                    </v-list-item-title>
                    <v-list-item-subtitle>
                        {{ formatTime(e.start) }} - {{ formatTime(e.end) }} ·
                        {{ formatDuration(e.start, e.end) }}
                    </v-list-item-subtitle>
                    <v-list-item-subtitle>
                        {{
                            e.rooms.length > 0
                                ? e.rooms.map((r) => r.name).join(', ')
                                : 'Salle non précisée'
                        }}
                    </v-list-item-subtitle>
                </v-list-item>
            </v-list>
        </v-card>
    </v-dialog>
</template>
