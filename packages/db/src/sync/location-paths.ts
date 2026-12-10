import type { ParsedEvent } from '@studysuite/shared'
import { collectRoomPaths } from '@studysuite/shared/room-path'
import { sql } from 'drizzle-orm'
import type { createDb } from '../client.js'

type Db = ReturnType<typeof createDb>

/**
 * Stores the path each room of a scrape was printed with, and returns how many
 * rooms changed.
 *
 * A pass of its own rather than part of `applyWeekEvents`: rooms are only
 * written there for events it inserts, and on an ordinary run nearly every
 * event is untouched, so existing rooms would never get a path. Call it after
 * reconciling, when every room of the scrape exists.
 *
 * A room printed without a path keeps the one it has: the planning omits the
 * line on some events, and that is not the room moving.
 */
export async function updateLocationPaths(db: Db, events: readonly ParsedEvent[]): Promise<number> {
    const paths = collectRoomPaths(events)
    if (paths.size === 0) return 0
    const values = sql.join(
        [...paths].map(([name, path]) => sql`(${name}, ${path})`),
        sql`, `,
    )
    const changed = await db.execute(sql`
        update locations as l set path = v.path
        from (values ${values}) as v(name, path)
        where l.name = v.name and l.path is distinct from v.path
        returning l.id`)
    return changed.length
}
