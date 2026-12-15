import { z } from 'zod'
import { ScraperSourceSchema } from '@studysuite/shared'
import { loadConfig, zInt } from '@studysuite/shared/config'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'

const schema = z.object({
    database: z.object({
        url: z.string().min(1),
    }),
    scrape: z.object({
        url: z.string().url(),
        /**
         * Written into `events.source`, and the only rows this scraper
         * reconciles. Rename it only after relabelling the existing rows
         * (`UPDATE events SET source = '<new>' WHERE source = '<old>'`), or
         * the next run duplicates every event.
         */
        source: ScraperSourceSchema,
        intervalMs: zInt.positive().default(1_800_000),
        /** How far back to reconcile, in days. */
        pastDays: zInt.positive().default(30),
        /** How far ahead. The planning is usually published a year out. */
        futureDays: zInt.positive().default(365),
        /**
         * Port for `POST /scrape`, which runs a scrape now. Unset: no server.
         * Unauthenticated, so only for a private network (see watch/trigger.ts).
         */
        triggerPort: zInt.positive().optional(),
        /**
         * A `resources.json` from the proseconsult toolkit (`[{ id, path, name }]`).
         * Set, the scraper fetches every resource in it, not only the ones the
         * `data=` blob unlocks: the ADE session reads any of them. Unset, it
         * scrapes the blob's resources alone, as it always did.
         */
        resourceMap: z.string().min(1).optional(),
        /**
         * Weeks per `getTimetable` call. A whole year of 60 resources makes the
         * IUT's gateway give up (504), so the range is fetched in slices.
         */
        weeksPerCall: zInt.positive().default(8),
    }),
})

export const config = loadConfig({
    schema,
    // CONFIG_PATH lets the deployment point at a file mounted next to compose.yml.
    yamlPath:
        process.env.CONFIG_PATH ??
        resolve(dirname(fileURLToPath(import.meta.url)), '..', 'config.yaml'),
    envMap: {
        DATABASE_URL: 'database.url',
        PROSECONSULT_URL: 'scrape.url',
        SCRAPE_SOURCE: 'scrape.source',
        SCRAPE_INTERVAL_MS: 'scrape.intervalMs',
        SCRAPE_PAST_DAYS: 'scrape.pastDays',
        SCRAPE_FUTURE_DAYS: 'scrape.futureDays',
        SCRAPE_TRIGGER_PORT: 'scrape.triggerPort',
        SCRAPE_RESOURCE_MAP: 'scrape.resourceMap',
        SCRAPE_WEEKS_PER_CALL: 'scrape.weeksPerCall',
    },
})

export type Config = z.infer<typeof schema>
