import { createRoute, OpenAPIHono, z } from '@hono/zod-openapi'
import { and, asc, eq, inArray } from 'drizzle-orm'
import { MANUAL_EVENT_SOURCE } from '@studysuite/shared'
import {
    assignments,
    eventLocations,
    eventStudentGroups,
    events,
    locations,
    shiftedDueDate,
    studentGroups,
} from '@studysuite/db'
import { db } from '../../db.js'
import { requireAuth, requireAdmin, type AuthEnv } from '../../middleware/auth.js'
import {
    EventDtoSchema,
    IdParamSchema,
    dataResponse,
    errorResponse,
} from '../../schemas/responses.js'
import { eventToDto, withEventRelations } from '../../lib/serialize.js'

// Events an admin adds by hand: a hackathon, a game jam. They live in `events`
// like the courses, under the `manual` source, which no scraper reconciles, so
// every planning, reminder and feed shows them with no code of their own.

const EventBodySchema = z
    .object({
        title: z.string().trim().min(1).max(200).openapi({ example: "Nuit de l'Info" }),
        startDate: z
            .string()
            .datetime({ offset: true })
            .openapi({ example: '2026-12-03T16:30:00+01:00' }),
        endDate: z
            .string()
            .datetime({ offset: true })
            .openapi({ example: '2026-12-03T23:59:00+01:00' }),
        groupIds: z.array(z.string().uuid()).min(1).openapi({
            description:
                'The groups it is for. A year group reaches every class under it, as a course does.',
        }),
        roomIds: z.array(z.string().uuid()).default([]),
        color: z
            .string()
            .regex(/^#[0-9a-f]{6}$/i)
            .nullable()
            .default(null)
            .openapi({ example: '#ffd8a8' }),
    })
    .refine((b) => new Date(b.endDate) > new Date(b.startDate), {
        message: 'endDate must be after startDate',
        path: ['endDate'],
    })
    .openapi('ManualEventBody')

type EventBody = z.infer<typeof EventBodySchema>

const app = new OpenAPIHono<AuthEnv>()
app.use(requireAuth, requireAdmin)

const notFound = { error: { code: 'NOT_FOUND', message: 'Manual event not found' } } as const

/** The ids among `ids` that name no row, so a typo answers 400 rather than a 500 from the FK. */
async function missingIds(
    table: typeof studentGroups | typeof locations,
    ids: string[],
): Promise<string[]> {
    if (ids.length === 0) return []
    const found = await db.select({ id: table.id }).from(table).where(inArray(table.id, ids))
    const known = new Set(found.map((r) => r.id))
    return ids.filter((id) => !known.has(id))
}

async function validateRefs(body: EventBody) {
    const groups = await missingIds(studentGroups, body.groupIds)
    const rooms = await missingIds(locations, body.roomIds)
    if (groups.length === 0 && rooms.length === 0) return null
    return {
        error: {
            code: 'BAD_REQUEST',
            message: `Unknown ${groups.length ? `groups ${groups.join(', ')}` : `rooms ${rooms.join(', ')}`}`,
        },
    } as const
}

async function loadManual(id: string) {
    return db.query.events.findFirst({
        where: and(eq(events.id, id), eq(events.source, MANUAL_EVENT_SOURCE)),
        with: withEventRelations,
    })
}

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0]

async function insertRelations(tx: Tx, eventId: string, body: EventBody) {
    const groupIds = [...new Set(body.groupIds)]
    const roomIds = [...new Set(body.roomIds)]
    await tx
        .insert(eventStudentGroups)
        .values(groupIds.map((studentGroupId) => ({ eventId, studentGroupId })))
    if (roomIds.length > 0) {
        await tx
            .insert(eventLocations)
            .values(roomIds.map((locationId) => ({ eventId, locationId })))
    }
}

app.openapi(
    createRoute({
        method: 'get',
        path: '/',
        operationId: 'adminListManualEvents',
        summary: 'List the events added by hand',
        tags: ['Admin'],
        security: [{ Bearer: [] }],
        responses: {
            200: dataResponse(z.array(EventDtoSchema), 'Every manual event, by start'),
            401: errorResponse('Unauthorized'),
        },
    }),
    async (c) => {
        const rows = await db.query.events.findMany({
            where: eq(events.source, MANUAL_EVENT_SOURCE),
            with: withEventRelations,
            orderBy: asc(events.startDate),
        })
        return c.json({ data: rows.map((r) => eventToDto(r, 'iso')) }, 200)
    },
)

app.openapi(
    createRoute({
        method: 'post',
        path: '/',
        operationId: 'adminCreateManualEvent',
        summary: 'Add an event by hand',
        description:
            'Stored under the `manual` source, which no scraper touches. Writes nothing to the change feed.',
        tags: ['Admin'],
        security: [{ Bearer: [] }],
        request: {
            body: { content: { 'application/json': { schema: EventBodySchema } }, required: true },
        },
        responses: {
            201: dataResponse(EventDtoSchema, 'Created event'),
            400: errorResponse('Unknown group or room'),
            401: errorResponse('Unauthorized'),
        },
    }),
    async (c) => {
        const body = c.req.valid('json')
        const invalid = await validateRefs(body)
        if (invalid) return c.json(invalid, 400)

        const id = await db.transaction(async (tx) => {
            const [created] = await tx
                .insert(events)
                .values({
                    source: MANUAL_EVENT_SOURCE,
                    title: body.title,
                    startDate: new Date(body.startDate),
                    endDate: new Date(body.endDate),
                    color: body.color,
                })
                .returning({ id: events.id })
            await insertRelations(tx, created.id, body)
            return created.id
        })

        const row = await loadManual(id)
        return c.json({ data: eventToDto(row!, 'iso') }, 201)
    },
)

app.openapi(
    createRoute({
        method: 'put',
        path: '/{id}',
        operationId: 'adminUpdateManualEvent',
        summary: 'Replace an event added by hand',
        description: 'Only `manual` events: a scraped course answers 404.',
        tags: ['Admin'],
        security: [{ Bearer: [] }],
        request: {
            params: IdParamSchema,
            body: { content: { 'application/json': { schema: EventBodySchema } }, required: true },
        },
        responses: {
            200: dataResponse(EventDtoSchema, 'Updated event'),
            400: errorResponse('Unknown group or room'),
            401: errorResponse('Unauthorized'),
            404: errorResponse('Not found'),
        },
    }),
    async (c) => {
        const { id } = c.req.valid('param')
        const body = c.req.valid('json')
        const invalid = await validateRefs(body)
        if (invalid) return c.json(invalid, 400)

        const found = await db.transaction(async (tx) => {
            const [before] = await tx
                .select({ startDate: events.startDate })
                .from(events)
                .where(and(eq(events.id, id), eq(events.source, MANUAL_EVENT_SOURCE)))
            if (!before) return false

            const updated = await tx
                .update(events)
                .set({
                    title: body.title,
                    startDate: new Date(body.startDate),
                    endDate: new Date(body.endDate),
                    color: body.color,
                    updatedAt: new Date(),
                })
                .where(and(eq(events.id, id), eq(events.source, MANUAL_EVENT_SOURCE)))
                .returning({ id: events.id })
            if (updated.length === 0) return false
            await tx.delete(eventStudentGroups).where(eq(eventStudentGroups.eventId, id))
            await tx.delete(eventLocations).where(eq(eventLocations.eventId, id))
            await insertRelations(tx, id, body)

            // The row keeps its id, so the homework stays linked; its due date
            // has to follow the new start by hand, and the name it keeps for
            // when the event is gone has to follow a rename.
            const newStart = new Date(body.startDate)
            await tx
                .update(assignments)
                .set({
                    eventTitle: body.title,
                    ...(newStart.getTime() !== before.startDate.getTime()
                        ? { dueDate: shiftedDueDate(before.startDate, newStart) }
                        : {}),
                })
                .where(eq(assignments.eventId, id))
            return true
        })
        if (!found) return c.json(notFound, 404)

        const row = await loadManual(id)
        return c.json({ data: eventToDto(row!, 'iso') }, 200)
    },
)

app.openapi(
    createRoute({
        method: 'delete',
        path: '/{id}',
        operationId: 'adminDeleteManualEvent',
        summary: 'Delete an event added by hand',
        description: 'Only `manual` events: a scraped course answers 404.',
        tags: ['Admin'],
        security: [{ Bearer: [] }],
        request: { params: IdParamSchema },
        responses: {
            200: dataResponse(z.object({ id: z.string().uuid() }), 'Deleted event'),
            401: errorResponse('Unauthorized'),
            404: errorResponse('Not found'),
        },
    }),
    async (c) => {
        const { id } = c.req.valid('param')
        const deleted = await db
            .delete(events)
            .where(and(eq(events.id, id), eq(events.source, MANUAL_EVENT_SOURCE)))
            .returning({ id: events.id })
        if (deleted.length === 0) return c.json(notFound, 404)
        return c.json({ data: { id: deleted[0].id } }, 200)
    },
)

export default app
