import { describe, expect, it } from 'vitest'
import { DEFAULT_SCRAPER_SOURCE, MANUAL_EVENT_SOURCE, ScraperSourceSchema } from './event-source.js'

describe('ScraperSourceSchema', () => {
    it('defaults to what every existing row carries', () => {
        expect(ScraperSourceSchema.parse(undefined)).toBe(DEFAULT_SCRAPER_SOURCE)
    })

    it('keeps a custom name', () => {
        expect(ScraperSourceSchema.parse(' scraper-ade-iut-mpl ')).toBe('scraper-ade-iut-mpl')
    })

    it('refuses the manual source, which the scraper would then delete', () => {
        expect(ScraperSourceSchema.safeParse(MANUAL_EVENT_SOURCE).success).toBe(false)
        expect(ScraperSourceSchema.safeParse('').success).toBe(false)
    })
})
