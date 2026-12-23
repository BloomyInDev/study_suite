<script setup lang="ts">
import { computed } from 'vue'
import { useDisplay } from 'vuetify'
import { mdiClose } from '@mdi/js'
import { useEventsStore } from '../stores/events.js'
import type { RoomWithDetails } from '../lib/types.js'
import { useWeekEvents } from '../lib/use-week-events.js'
import WeekCalendar from './WeekCalendar.vue'

const props = defineProps<{
    modelValue: boolean
    room: RoomWithDetails | null
    loading: boolean
}>()
const emit = defineEmits<{ 'update:modelValue': [value: boolean] }>()

const show = computed({
    get: () => props.modelValue,
    set: (v) => emit('update:modelValue', v),
})

const { mobile } = useDisplay()
const eventsStore = useEventsStore()

const { weekDate, weekEvents, weekLoading } = useWeekEvents(
    () => props.modelValue,
    () => props.room?.id,
    (id, date) => eventsStore.fetchRoomWeekEvents(id, date),
)
</script>

<template>
    <v-dialog v-model="show" :max-width="1100" :fullscreen="mobile" scrollable>
        <v-card>
            <div v-if="loading" class="d-flex flex-column justify-center align-center pa-8">
                <v-progress-circular indeterminate color="primary" />
                <p class="text-center mt-2">Récupération des informations de la salle</p>
            </div>
            <template v-else-if="room">
                <v-card-title class="text-h5 pt-4 px-4">
                    {{ room.name }}
                    <v-btn
                        :icon="mdiClose"
                        variant="text"
                        size="small"
                        class="float-right"
                        @click="show = false"
                    />
                </v-card-title>
                <v-card-text class="pa-4">
                    <div class="mb-6">
                        <v-chip
                            :color="room.available ? 'success' : 'error'"
                            class="font-weight-bold"
                        >
                            {{
                                room.available ? 'Actuellement disponible' : 'Actuellement occupée'
                            }}
                        </v-chip>
                    </div>
                    <h3 class="text-h6 mb-2 text-primary">Planning de la semaine</h3>
                    <WeekCalendar
                        v-model="weekDate"
                        :events="weekEvents"
                        :loading="weekLoading"
                        :height="mobile ? undefined : 560"
                        :min-height="mobile ? 400 : undefined"
                    />
                </v-card-text>
            </template>
        </v-card>
    </v-dialog>
</template>
