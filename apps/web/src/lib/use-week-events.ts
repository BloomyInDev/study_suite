import { ref, watch } from 'vue'
import { mondayOfWeek, skipSunday } from './date.js'
import type { Event } from './types.js'

/**
 * The week calendar of a details dialog (a teacher, a room): the week shown,
 * its events, and the fetch that follows both the subject and the paging.
 */
export function useWeekEvents(
    open: () => boolean,
    subjectId: () => string | undefined,
    fetchWeek: (id: string, date: Date) => Promise<Event[] | null>,
) {
    const weekDate = ref(skipSunday(new Date()))
    const weekEvents = ref<Event[]>([])
    const weekLoading = ref(false)
    // Paging faster than the api answers would otherwise let an older week land last.
    let requestId = 0

    async function loadWeek(id: string, date: Date) {
        const token = ++requestId
        weekLoading.value = true
        try {
            const events = await fetchWeek(id, date)
            if (token !== requestId) return
            weekEvents.value = events ?? []
        } finally {
            if (token === requestId) weekLoading.value = false
        }
    }

    // Reopening lands on the current week rather than wherever the last subject
    // was left. It runs before the subject itself arrives, so the fetch below sees it.
    watch(open, (isOpen) => {
        if (isOpen) weekDate.value = skipSunday(new Date())
    })

    watch([subjectId, weekDate], ([id, newDate], [oldId, oldDate]) => {
        if (!id) {
            requestId++
            weekEvents.value = []
            return
        }
        // On mobile the calendar pages a day at a time; the week it belongs to
        // is what the fetch covers.
        if (
            id === oldId &&
            oldDate &&
            mondayOfWeek(newDate).getTime() === mondayOfWeek(oldDate).getTime()
        )
            return
        void loadWeek(id, newDate)
    })

    return { weekDate, weekEvents, weekLoading }
}
