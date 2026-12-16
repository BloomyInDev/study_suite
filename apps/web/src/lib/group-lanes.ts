/**
 * Several groups' plannings in one grid, each in a lane of its own.
 *
 * v-calendar's `column` mode splits each cluster of overlapping courses in the
 * order they start, so with G1 and G4 picked, G1's course sat left at 8h and
 * right at 10h, and nothing on screen said whose was whose. Here every picked
 * group keeps the same slice of every day, and a course both have (a promo-wide
 * lecture) spans their lanes.
 */

import type { VCalendar } from 'vuetify/components'
import type { Event } from './types.js'

// vuetify exports neither type, so they are read off the component's prop.
type OverlapMode = Extract<
    NonNullable<VCalendar['$props']['eventOverlapMode']>,
    (...args: never[]) => unknown
>
type DayLayout = ReturnType<OverlapMode>
type ParsedEvent = Parameters<DayLayout>[1][number]
type Visual = ReturnType<DayLayout>[number]

/**
 * The lanes a course belongs to, as the first and last index: the lanes whose
 * groups it names. Each lane holds a picked group and its ancestors. A course
 * matching none (it should not happen, since the grid only holds the lanes'
 * courses) spans them all rather than vanish.
 */
export function laneRange(
    groupIds: readonly string[],
    lanes: readonly ReadonlySet<string>[],
): [number, number] {
    let first = -1
    let last = -1
    lanes.forEach((lane, i) => {
        if (!groupIds.some((id) => lane.has(id))) return
        if (first === -1) first = i
        last = i
    })
    return first === -1 ? [0, lanes.length - 1] : [first, last]
}

/**
 * An `event-overlap-mode` for v-calendar. Inside a lane, courses that overlap
 * each other still share it in columns, as `column` mode does.
 */
export function laneOverlapMode(lanes: readonly ReadonlySet<string>[]): OverlapMode {
    return () => (_day, dayEvents, timed) => {
        const sorted = [...dayEvents].sort(
            (a, b) =>
                a.startTimestampIdentifier - b.startTimestampIdentifier ||
                b.endTimestampIdentifier - a.endTimestampIdentifier,
        )
        const byRange = new Map<string, { range: [number, number]; events: ParsedEvent[] }>()
        for (const e of sorted) {
            // `full` is the course itself, as WeekCalendar hands it over.
            const course = e.input.full as Event | undefined
            const range = laneRange(course?.groups.map((g) => g.id) ?? [], lanes)
            const key = range.join('-')
            const bucket = byRange.get(key) ?? { range, events: [] }
            bucket.events.push(e)
            byRange.set(key, bucket)
        }

        const visuals: Visual[] = []
        for (const { range, events } of byRange.values()) {
            const laneLeft = (range[0] * 100) / lanes.length
            const laneWidth = ((range[1] - range[0] + 1) * 100) / lanes.length
            for (const cluster of overlapClusters(events)) {
                const columnCount = Math.max(...cluster.map((c) => c.column)) + 1
                for (const { event, column } of cluster) {
                    visuals.push({
                        event,
                        column,
                        columnCount,
                        left: timed ? laneLeft + (column * laneWidth) / columnCount : 0,
                        width: timed ? laneWidth / columnCount : 100,
                    })
                }
            }
        }
        return visuals
    }
}

/**
 * Splits courses sorted by start into runs that overlap one another, each
 * course in the first column free at its start.
 */
function overlapClusters(events: ParsedEvent[]) {
    const clusters: { event: ParsedEvent; column: number }[][] = []
    let current: { event: ParsedEvent; column: number }[] = []
    let columnEnds: number[] = []
    let clusterEnd = -Infinity
    for (const event of events) {
        if (event.startTimestampIdentifier >= clusterEnd && current.length > 0) {
            clusters.push(current)
            current = []
            columnEnds = []
            clusterEnd = -Infinity
        }
        let column = columnEnds.findIndex((end) => end <= event.startTimestampIdentifier)
        if (column === -1) column = columnEnds.length
        columnEnds[column] = event.endTimestampIdentifier
        current.push({ event, column })
        clusterEnd = Math.max(clusterEnd, event.endTimestampIdentifier)
    }
    if (current.length > 0) clusters.push(current)
    return clusters
}
