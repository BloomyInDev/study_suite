import { computed, ref, shallowRef, watch } from 'vue'
import { reportShown, useConnectionStore } from '../stores/connection.js'
import { useEventsStore } from '../stores/events.js'
import { useGroupsStore } from '../stores/groups.js'
import { mondayOfWeek } from './date.js'
import { nativeWeek, type PlanningOwner } from './native-planning.js'
import { Duration, type WeekAnswer } from './types.js'

interface WeekSource {
    /** Whose week: a teacher's when set, the groups' otherwise. */
    teacherId: () => string | null
    groupIds: () => string[]
    /** Any instant of the week. */
    date: () => Date
    hiddenTitles: () => string[]
    /** Set when that is the account's own timetable, which the Android app may hold. */
    owner: () => PlanningOwner | null
}

/**
 * A week of courses, loaded again when its source changes or the network comes
 * back. In the Android app, the copy it keeps shows first, then the api's answer
 * over it, unless that one failed, is older (a cache's) or incomplete.
 */
export function useWeek(source: WeekSource) {
    const eventsStore = useEventsStore()
    const groups = useGroupsStore()
    const connection = useConnectionStore()

    /** What to show. Null until the first answer. */
    const week = shallowRef<WeekAnswer | null>(null)
    const loading = ref(false)
    reportShown(() => week.value)

    // Until the groups load, a class is asked for without its ancestors: that answer
    // misses the promo-wide courses, which the app's copy has.
    const complete = () => source.teacherId() !== null || groups.allGroups.length > 0
    // Paging within a week shows the same courses, so the key holds its Monday.
    const key = computed(() =>
        JSON.stringify([
            source.teacherId() ?? [...source.groupIds()].sort(),
            mondayOfWeek(source.date()).getTime(),
            source.hiddenTitles(),
            source.owner(),
            complete(),
            connection.retries,
        ]),
    )

    // Switching between a teacher and a group, or paging faster than the api
    // answers, would otherwise let an older response land last.
    let requestId = 0

    async function load() {
        if (import.meta.env.SSR) return
        const token = ++requestId
        const teacherId = source.teacherId()
        const groupIds = source.groupIds()
        const owner = source.owner()
        const date = source.date()
        const hiddenTitles = source.hiddenTitles()
        if (teacherId === null && groupIds.length === 0) {
            week.value = { events: [], answeredAt: null, stale: false }
            loading.value = false
            return
        }

        loading.value = true
        let answered = false
        const native = owner
            ? nativeWeek(owner, date, hiddenTitles).then((copy) => {
                  if (copy && !answered && token === requestId) week.value = copy
                  return copy
              })
            : null
        const answer = await (
            teacherId !== null
                ? eventsStore.fetchTeacherWeekAnswer(teacherId, date)
                : eventsStore.fetchAnswer(groupIds, Duration.WEEK, mondayOfWeek(date), hiddenTitles)
        ).catch((): WeekAnswer => ({ events: [], answeredAt: null, stale: true }))
        const copy = await native
        if (token !== requestId) return
        answered = true
        loading.value = false

        const older =
            copy !== null &&
            (answer.answeredAt === null ||
                (copy.answeredAt !== null && answer.answeredAt < copy.answeredAt))
        week.value = copy && (older || !complete()) ? { ...copy, stale: answer.stale } : answer
    }

    watch(key, () => void load(), { immediate: true })

    return { week, loading }
}
