import { eq } from 'drizzle-orm'
import type { createDb } from '../client.js'
import { eventLocations, locations } from '../schema/index.js'

type Db = ReturnType<typeof createDb>

/**
 * The names of the rooms some event is held in, whatever its source.
 *
 * Only rooms in use: `locations` keeps rows no event points at any more, and
 * one of them can be a misread group (`Q2`), which this would turn back into
 * a room.
 */
export async function roomNamesInUse(db: Db): Promise<Set<string>> {
    const rows = await db
        .selectDistinct({ name: locations.name })
        .from(locations)
        .innerJoin(eventLocations, eq(eventLocations.locationId, locations.id))
    return new Set(rows.map((r) => r.name))
}
