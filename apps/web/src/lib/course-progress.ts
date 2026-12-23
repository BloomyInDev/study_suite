import { scrapedColor } from '@studysuite/shared/color'
import { parisDate, parisParts } from '@studysuite/shared/time'
import type { Event } from './types.js'

/**
 * How far each course of the semester has gone, counted on the published
 * planning. Kept simple on purpose: courses are grouped by their exact title,
 * and the threshold plus one word filter is all the cleaning there is.
 *
 * A course split per group ("Droit … -A"), a one-off meeting or a sprint
 * delivery has a single session and never reaches the threshold. Tests, exams
 * and make-ups come in twos and threes, hence the filter. Measured on prod in
 * November 2026: 15 to 18 bars per class, plus the short real series (a
 * three-session "Git avancé", an SAE kick-off) that a threshold of 5 dropped.
 */
export const MIN_SESSIONS = 2
const NOT_A_COURSE = /test|examen|rattrapage|interro/i

/** The semester `now` falls in, Paris time: 1 September to 1 February, or 1 February to 1 September. */
export function semesterWindow(now: Date): { from: Date; to: Date } {
    const { year, month } = parisParts(now)
    if (month >= 9) return { from: parisDate(year, 9, 1), to: parisDate(year + 1, 2, 1) }
    if (month === 1) return { from: parisDate(year - 1, 9, 1), to: parisDate(year, 2, 1) }
    return { from: parisDate(year, 2, 1), to: parisDate(year, 9, 1) }
}

export interface CourseProgress {
    title: string
    /** Sessions that have started. */
    done: number
    total: number
    /** The colour the planning paints the course with, null when it paints none. */
    color: string | null
}

/**
 * The planning paints some courses white or light grey, which a bar on a grey
 * track on a white card cannot show. Those, hueless and light, give way to the
 * theme colour; the saturated pastels (yellow, pink, light blue) stay.
 */
export function visibleBarColor(hex: string | null): string | null {
    if (!hex) return null
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [
        number,
        number,
        number,
    ]
    const hueless = Math.max(r, g, b) - Math.min(r, g, b) < 24
    return hueless && Math.min(r, g, b) > 180 ? null : hex
}

/** Courses in progress first, then those not started, then the finished ones. */
function stage(p: CourseProgress): number {
    if (p.done >= p.total) return 2
    return p.done > 0 ? 0 : 1
}

export function courseProgress(
    events: Event[],
    now: Date,
    hiddenTitles: string[] = [],
): CourseProgress[] {
    const byTitle = new Map<string, CourseProgress>()
    // Per title, how often each colour is used: a CM and a TD of one course may
    // be painted differently, and the bar takes the most common.
    const colours = new Map<string, Map<string, number>>()
    for (const e of events) {
        if (hiddenTitles.includes(e.title) || NOT_A_COURSE.test(e.title)) continue
        const p = byTitle.get(e.title) ?? { title: e.title, done: 0, total: 0, color: null }
        p.total++
        if (e.start <= now) p.done++
        byTitle.set(e.title, p)
        const colour = scrapedColor(e.color)
        if (colour) {
            const counts = colours.get(e.title) ?? new Map<string, number>()
            counts.set(colour, (counts.get(colour) ?? 0) + 1)
            colours.set(e.title, counts)
        }
    }
    for (const [title, counts] of colours) {
        const [top] = [...counts].sort((a, b) => b[1] - a[1])
        byTitle.get(title)!.color = visibleBarColor(top?.[0] ?? null)
    }
    return [...byTitle.values()]
        .filter((p) => p.total >= MIN_SESSIONS)
        .sort((a, b) => stage(a) - stage(b) || a.title.localeCompare(b.title, 'fr'))
}

/**
 * The sessions of one course still ahead, the one under way included, soonest
 * first. Matched on the exact title, like the progress bars.
 */
export function upcomingSessions(events: Event[], title: string, now: Date): Event[] {
    return events
        .filter((e) => e.title === title && e.end > now)
        .sort((a, b) => a.start.getTime() - b.start.getTime())
}

/** `1h30`, `2h`, `45 min`. */
export function formatDuration(start: Date, end: Date): string {
    const minutes = Math.round((end.getTime() - start.getTime()) / 60_000)
    const h = Math.floor(minutes / 60)
    const m = minutes % 60
    if (h === 0) return `${m} min`
    return m === 0 ? `${h}h` : `${h}h${String(m).padStart(2, '0')}`
}
