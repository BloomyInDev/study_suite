import type { ParsedEvent } from './schemas/event.js'

/**
 * Where a room is, read from the path line the planning prints under it:
 * `Montpellier / IUT Montpellier - Sète : Site de Mtp / K / 1`.
 *
 * The line is typed by hand in ADE, so its shape varies. Four segments are
 * city, site, building, floor. Two are city and site
 * (`Sète / Pôle Universitaire Michèle Weil`). Three have no city
 * (`ENSCM / Bât F / RdC`). The floor is written `0`, `RdC`, `Rdc` or left
 * empty (`… / A /`). Anything it does not say is `null`.
 */
export interface RoomPlace {
    city: string | null
    site: string | null
    building: string | null
    /** 0 for the ground floor. */
    floor: number | null
}

const orNull = (s: string | undefined): string | null => {
    const v = s?.replace(/\s+/g, ' ').trim()
    return v ? v : null
}

function readFloor(s: string | undefined): number | null {
    const v = orNull(s)
    if (v === null) return null
    if (/^r(d|ez)[- ]?(c|de[- ]chauss[ée]e)$/i.test(v)) return 0
    return /^\d+$/.test(v) ? Number(v) : null
}

const readBuilding = (s: string | undefined) => orNull(s?.replace(/^\s*b[âa]t(\.|iment)?\s+/i, ''))

export function parseRoomPath(path: string): RoomPlace {
    const seg = path.split('/')
    if (seg.length >= 4) {
        return {
            city: orNull(seg[0]),
            site: orNull(seg[1]),
            building: readBuilding(seg[2]),
            floor: readFloor(seg[3]),
        }
    }
    if (seg.length === 3) {
        return {
            city: null,
            site: orNull(seg[0]),
            building: readBuilding(seg[1]),
            floor: readFloor(seg[2]),
        }
    }
    return { city: orNull(seg[0]), site: orNull(seg[1]), building: null, floor: null }
}

/**
 * The path each room of a scrape was printed with. A room seen with two
 * different paths in one scrape (never observed so far) keeps the one printed
 * most often. Rooms printed without one are left out, so writing the result
 * never erases a path a room already has.
 */
export function collectRoomPaths(events: readonly ParsedEvent[]): Map<string, string> {
    const counts = new Map<string, Map<string, number>>()
    for (const event of events) {
        for (const { name, path } of event.rooms) {
            if (!path) continue
            const byPath = counts.get(name) ?? new Map<string, number>()
            byPath.set(path, (byPath.get(path) ?? 0) + 1)
            counts.set(name, byPath)
        }
    }
    const out = new Map<string, string>()
    for (const [name, byPath] of counts) {
        let best = ''
        let bestCount = 0
        for (const [path, n] of byPath) {
            if (n > bestCount) [best, bestCount] = [path, n]
        }
        out.set(name, best)
    }
    return out
}
