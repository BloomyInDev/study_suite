import { requestPlanning } from './android-app.js'
import { addParisDays, mondayOfWeek } from './date.js'
import { enhanceEvent, type ApiEvent, type WeekAnswer } from './types.js'

/** The Android app's timetable file, written by Timetable.kt. */
interface NativePlanning {
    /** Whose timetable it is: a class, its ancestors' courses included, or a teacher. */
    groupId: string | null
    teacherId: string | null
    /** The window it covers, whole Paris weeks. */
    from: string
    to: string
    /** Epoch ms, by the server's clock. */
    syncedAt: number
    /** Hidden courses included. */
    events: ApiEvent[]
}

/** The account's own timetable: what the app keeps, and nothing else. */
export type PlanningOwner = { groupId: string } | { teacherId: string }

/**
 * The week of `date` from the Android app's copy, which it syncs in the
 * background: on screen at once, and still there with no network. Null when the
 * app has none for this owner and week, and in a browser.
 */
export async function nativeWeek(
    owner: PlanningOwner,
    date: Date,
    hiddenTitles: string[],
): Promise<WeekAnswer | null> {
    const planning = (await requestPlanning()) as NativePlanning | null
    if (!planning) return null
    const isOwners =
        'teacherId' in owner
            ? planning.teacherId === owner.teacherId
            : planning.groupId === owner.groupId
    const from = mondayOfWeek(date)
    const to = addParisDays(from, 7)
    if (!isOwners || from < new Date(planning.from) || to > new Date(planning.to)) return null
    return {
        events: planning.events
            .map(enhanceEvent)
            .filter((e) => e.start >= from && e.start < to && !hiddenTitles.includes(e.title)),
        answeredAt: planning.syncedAt,
        // Not known yet: the api is asked at the same time.
        stale: false,
    }
}
