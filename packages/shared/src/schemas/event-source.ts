import { z } from 'zod'

/**
 * `events.source` of the events an admin adds by hand. No scraper may use it:
 * a scraper deletes the rows of its own source that it did not return.
 */
export const MANUAL_EVENT_SOURCE = 'manual'

/** What every row carried before sources were configurable. */
export const DEFAULT_SCRAPER_SOURCE = 'prose'

/**
 * The name a scraper writes into `events.source` and reconciles against.
 * Renaming it on a running deployment needs the existing rows relabelled
 * first, or the next run sees none of them and inserts the week again.
 */
export const ScraperSourceSchema = z
    .string()
    .trim()
    .min(1)
    .refine((s) => s !== MANUAL_EVENT_SOURCE, {
        message: `"${MANUAL_EVENT_SOURCE}" is reserved for events added by an admin`,
    })
    .default(DEFAULT_SCRAPER_SOURCE)
