import { describe, expect, it } from 'vitest'
import type { ParsedEvent } from './schemas/event.js'
import { collectRoomPaths, parseRoomPath } from './room-path.js'

// Every shape found in a full scrape of the IUT's ADE (2026-27, 46 distinct paths).
describe('parseRoomPath', () => {
    it('reads city, site, building and floor', () => {
        expect(parseRoomPath('Montpellier / IUT Montpellier - Sète : Site de Mtp / K / 1')).toEqual(
            {
                city: 'Montpellier',
                site: 'IUT Montpellier - Sète : Site de Mtp',
                building: 'K',
                floor: 1,
            },
        )
        expect(parseRoomPath('Sète / IUT Montpellier - Sète : Site de Sète / 1 / 2')).toEqual({
            city: 'Sète',
            site: 'IUT Montpellier - Sète : Site de Sète',
            building: '1',
            floor: 2,
        })
    })

    it('reads every spelling of the ground floor as 0', () => {
        for (const f of ['0', 'RdC', 'Rdc']) {
            expect(parseRoomPath(`Montpellier / Triolet / 12 / ${f}`).floor).toBe(0)
        }
    })

    it('leaves an empty floor unknown', () => {
        expect(
            parseRoomPath('Montpellier / IUT Montpellier - Sète : Site de Mtp / A /'),
        ).toMatchObject({
            building: 'A',
            floor: null,
        })
    })

    it('reads a site with no building or floor', () => {
        expect(parseRoomPath('Sète / Pôle Universitaire Michèle Weil')).toEqual({
            city: 'Sète',
            site: 'Pôle Universitaire Michèle Weil',
            building: null,
            floor: null,
        })
    })

    it('reads a path with no city, and drops the "Bât" prefix', () => {
        expect(parseRoomPath('ENSCM  / Bât F / RdC')).toEqual({
            city: null,
            site: 'ENSCM',
            building: 'F',
            floor: 0,
        })
    })

    it('does not invent a floor it cannot read', () => {
        expect(parseRoomPath('Montpellier / Site / K / mezzanine').floor).toBeNull()
    })
})

const event = (rooms: ParsedEvent['rooms']): ParsedEvent => ({
    title: 'x',
    startDate: new Date(0),
    endDate: new Date(0),
    rooms,
    teachers: [],
    groups: [],
})

describe('collectRoomPaths', () => {
    it('keeps rooms printed with a path, and only those', () => {
        const paths = collectRoomPaths([
            event([
                { name: 'K212', path: 'Montpellier / Mtp / K / 2' },
                { name: 'Salle indéterminée' },
            ]),
        ])
        expect([...paths]).toEqual([['K212', 'Montpellier / Mtp / K / 2']])
    })

    it('keeps the path printed most often when a room has two', () => {
        const a = 'Montpellier / Mtp / A / 0'
        const b = 'Montpellier / Mtp / A / 1'
        const paths = collectRoomPaths([
            event([{ name: 'A101', path: b }]),
            event([{ name: 'A101', path: a }]),
            event([{ name: 'A101', path: a }]),
        ])
        expect(paths.get('A101')).toBe(a)
    })
})
