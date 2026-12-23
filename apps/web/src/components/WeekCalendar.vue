<script setup lang="ts">
import { computed, onMounted, onUnmounted, watch } from 'vue'
import { useDisplay } from 'vuetify'
import { mdiCalendarToday, mdiCalendarWeek, mdiChevronLeft, mdiChevronRight } from '@mdi/js'
import type { Event } from '../lib/types.js'
import CalendarEvent from './CalendarEvent.vue'
import CurrentTimeLine from './CurrentTimeLine.vue'
import {
    dayFormat,
    nextDay,
    previousDay,
    skipSunday,
    toCalendarLocalDate,
    weekdayFormat,
    weekdayShortFormat,
} from '../lib/date.js'
import { useCalendarView, type CalendarView } from '../lib/calendar-view.js'
import { useNow } from '../lib/use-now.js'
import { laneOverlapMode } from '../lib/group-lanes.js'

const props = withDefaults(
    defineProps<{
        events: Event[]
        loading?: boolean
        /** Arrow keys page the week. Off for a second calendar on the same screen. */
        keyboardNav?: boolean
        height?: number | string
        minHeight?: number | string
        /**
         * The day/week toggle next to the arrows. Off when the parent draws its
         * own switch with the `append` slot's `mode` and `setMode`.
         */
        viewToggle?: boolean
        /**
         * Several groups' plannings side by side: one set of group ids per lane,
         * each a picked group and its ancestors. See `lib/group-lanes.ts`.
         */
        lanes?: ReadonlySet<string>[]
    }>(),
    {
        loading: false,
        keyboardNav: true,
        height: undefined,
        minHeight: 400,
        viewToggle: true,
        lanes: undefined,
    },
)

const date = defineModel<Date>({ required: true })

// Not `height`: the template would read it in place of the prop of that name.
const { mobile, width, height: screenHeight } = useDisplay()
const now = useNow()
const { view, mode, setMode } = useCalendarView(width, screenHeight)
const showWeek = computed(() => view.value === 'week')
const viewModel = computed<CalendarView>({ get: () => view.value, set: setMode })
// Six columns under ~960px leave no room for "mercredi".
const weekdayFmt = computed(() =>
    showWeek.value && width.value < 960 ? weekdayShortFormat : weekdayFormat,
)

// A Sunday renders as Mon–Sat of the ended week plus the next Monday, and pages
// a week away from what the parent fetches (see `skipSunday`). Snap whatever
// comes in, so no caller has to remember.
watch(
    date,
    (d) => {
        const snapped = skipSunday(d)
        if (snapped !== d) date.value = snapped
    },
    { immediate: true },
)

// See `toCalendarLocalDate`: the grid must get the same reading as the events.
const calendarDate = computed(() => toCalendarLocalDate(date.value))

const calendarEvents = computed(() =>
    props.events.map((e) => ({
        name: e.title,
        start: toCalendarLocalDate(e.start),
        end: toCalendarLocalDate(e.end),
        // The planning's own colour is the course's category; 'primary' is the
        // fallback for a row scraped before it was read.
        color: e.color ?? 'primary',
        timed: true,
        full: e,
    })),
)

const overlapMode = computed(() =>
    props.lanes && props.lanes.length > 1 ? laneOverlapMode(props.lanes) : 'column',
)

const previous = () => previousDay(date, showWeek.value ? 7 : 1)
const next = () => nextDay(date, showWeek.value ? 7 : 1)
const formatInterval = (ts: { hour: number }) => `${ts.hour}:00`

const onKeydown = (e: KeyboardEvent) => {
    if (e.key === 'ArrowLeft') previous()
    else if (e.key === 'ArrowRight') next()
}

onMounted(() => {
    if (props.keyboardNav) document.addEventListener('keydown', onKeydown)
})
onUnmounted(() => document.removeEventListener('keydown', onKeydown))
</script>

<template>
    <v-row align="center" class="mb-4">
        <!-- Equal growing sides keep the arrows centred while leaving the actions
             room for a labelled day/week switch: thirds clipped it at 1280px. -->
        <v-col cols="12" lg class="d-flex align-center">
            <slot name="prepend" />
        </v-col>
        <v-col lg="auto" class="d-flex justify-start justify-lg-center align-center">
            <v-btn
                variant="text"
                :size="mobile ? 'small' : undefined"
                @click="previous"
                :icon="mdiChevronLeft"
            />
            <v-btn
                variant="outlined"
                :size="mobile ? 'small' : undefined"
                :class="mobile ? '' : 'mx-4'"
                @click="date = skipSunday(new Date())"
            >
                Aujourd'hui
            </v-btn>
            <v-btn
                variant="text"
                :size="mobile ? 'small' : undefined"
                @click="next"
                :icon="mdiChevronRight"
            />
            <v-btn-toggle
                v-if="viewToggle"
                v-model="viewModel"
                mandatory
                density="compact"
                variant="outlined"
                divided
                class="ml-2"
            >
                <v-btn value="day" :icon="mdiCalendarToday" aria-label="Jour" title="Jour" />
                <v-btn value="week" :icon="mdiCalendarWeek" aria-label="Semaine" title="Semaine" />
            </v-btn-toggle>
        </v-col>
        <v-col cols="auto" lg class="d-flex justify-end align-center ga-2">
            <slot name="append" :mode="mode" :set-mode="setMode" />
        </v-col>
    </v-row>
    <v-sheet class="position-relative d-flex flex-column" :height="height" :min-height="minHeight">
        <v-progress-linear :active="loading" indeterminate color="primary" absolute top />
        <v-calendar
            class="flex-grow-1"
            :events="calendarEvents"
            :model-value="calendarDate"
            color="primary"
            :type="view"
            :weekday-format="weekdayFmt"
            :day-format="dayFormat"
            :weekdays="[1, 2, 3, 4, 5, 6]"
            :interval-format="formatInterval"
            :first-interval="7"
            :interval-count="13"
            :event-overlap-mode="overlapMode"
        >
            <template #event="{ event }">
                <CalendarEvent :event="event" />
            </template>
            <template #day-body="day">
                <CurrentTimeLine :day="day" :now="now" />
            </template>
        </v-calendar>
    </v-sheet>
</template>

<style scoped>
.position-relative {
    position: relative;
}

/* The day button is a 40px circle sized for one or two digits: `08/12`
   (see `dayFormat`) needs a pill. */
:deep(.v-calendar-daily_head-day-label .v-icon-btn) {
    width: auto;
    padding-inline: 10px;
    border-radius: 20px;
}
</style>
