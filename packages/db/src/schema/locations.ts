import { pgTable, text, uuid } from 'drizzle-orm/pg-core'

export const locations = pgTable('locations', {
    id: uuid('id').primaryKey().defaultRandom(),
    name: text('name').notNull().unique(),
    /**
     * The line the planning prints under the room (`Montpellier / … / K / 1`),
     * raw: `parseRoomPath` in `@studysuite/shared/room-path` reads it.
     * Written by `updateLocationPaths`, never back to null.
     */
    path: text('path'),
})
