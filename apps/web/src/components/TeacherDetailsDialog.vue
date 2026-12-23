<script setup lang="ts">
import { computed } from 'vue'
import { useDisplay } from 'vuetify'
import { mdiCalendarWeek, mdiClockOutline, mdiClose, mdiMapMarker } from '@mdi/js'
import { useEventsStore } from '../stores/events.js'
import { formatTime } from '../lib/date.js'
import type { TeacherWithDetails } from '../lib/types.js'
import { useWeekEvents } from '../lib/use-week-events.js'
import EventDetailsDialog from './EventDetailsDialog.vue'
import WeekCalendar from './WeekCalendar.vue'

const props = defineProps<{
    modelValue: boolean
    teacher: TeacherWithDetails | null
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
    () => props.teacher?.id,
    (id, date) => eventsStore.fetchTeacherWeekEvents(id, date),
)
</script>

<template>
    <v-dialog v-model="show" :max-width="1100" :fullscreen="mobile" scrollable>
        <v-card>
            <div v-if="loading" class="d-flex flex-column justify-center align-center pa-8">
                <v-progress-circular indeterminate color="primary" />
                <p class="text-center mt-2">Récupération des informations de l'enseignant</p>
            </div>
            <template v-else-if="teacher">
                <v-card-title class="text-h5 pt-4 px-4">
                    {{ teacher.firstName }} {{ teacher.lastName }}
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
                            :color="teacher.available ? 'success' : 'error'"
                            class="font-weight-bold"
                        >
                            {{
                                teacher.available
                                    ? 'Actuellement disponible'
                                    : 'Actuellement en cours'
                            }}
                        </v-chip>
                    </div>
                    <div v-if="teacher.currentEvent" class="mb-6">
                        <h3 class="text-h6 mb-2 text-primary">Cours actuel</h3>
                        <EventDetailsDialog :event="teacher.currentEvent">
                            <template #activator="{ props: aProps }">
                                <v-card
                                    v-bind="aProps"
                                    variant="tonal"
                                    color="primary"
                                    class="pa-2 cursor-pointer"
                                    link
                                >
                                    <v-card-item>
                                        <template #title>{{
                                            teacher.currentEvent!.title
                                        }}</template>
                                        <template #subtitle>
                                            <div class="d-flex align-center mt-1">
                                                <v-icon
                                                    :icon="mdiMapMarker"
                                                    size="small"
                                                    class="mr-1"
                                                />
                                                {{
                                                    teacher
                                                        .currentEvent!.rooms.map((r) => r.name)
                                                        .join(', ')
                                                }}
                                            </div>
                                            <div class="d-flex align-center mt-1">
                                                <v-icon
                                                    :icon="mdiClockOutline"
                                                    size="small"
                                                    class="mr-1"
                                                />
                                                {{ formatTime(teacher.currentEvent!.start) }} -
                                                {{ formatTime(teacher.currentEvent!.end) }}
                                            </div>
                                        </template>
                                    </v-card-item>
                                </v-card>
                            </template>
                        </EventDetailsDialog>
                    </div>
                    <div class="d-flex align-center flex-wrap ga-2 mb-2">
                        <h3 class="text-h6 text-primary">Planning de la semaine</h3>
                        <v-spacer />
                        <v-btn
                            variant="tonal"
                            :prepend-icon="mdiCalendarWeek"
                            :to="{ path: '/planning', query: { teacher: teacher.id } }"
                        >
                            Voir le planning complet
                        </v-btn>
                    </div>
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
