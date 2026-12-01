import { swaggerUI } from '@hono/swagger-ui'
import { OpenAPIHono } from '@hono/zod-openapi'
import { Hono } from 'hono'
import { cors } from 'hono/cors'
import { config } from './config.js'
import { startReminderTick } from './lib/reminder-tick.js'
import { startDiscordReminderTick } from './lib/discord-reminder-tick.js'
import { createSsrHandler, ssrDisabled } from './lib/ssr.js'
import { listGroups } from './lib/groups.js'
import authController from './controllers/auth.js'
import configController from './controllers/config.js'
import calendarController from './controllers/calendar.js'
import ogController from './controllers/og.js'
import assignmentsController from './controllers/assignments.js'
import botController from './controllers/bot.js'
import eventsController from './controllers/events.js'
import groupsController from './controllers/groups.js'
import pushController from './controllers/push.js'
import remindersController from './controllers/reminders.js'
import roomsController from './controllers/rooms.js'
import teachersController from './controllers/teachers.js'
import adminUsersController from './controllers/admin/users.js'
import adminGuildsController from './controllers/admin/guilds.js'
import adminIutMappingsController from './controllers/admin/iut-mappings.js'
import adminEventsController from './controllers/admin/events.js'

const _app = new OpenAPIHono()

_app.openAPIRegistry.registerComponent('securitySchemes', 'Bearer', {
    type: 'http',
    scheme: 'bearer',
    bearerFormat: 'JWT',
})

_app.openAPIRegistry.registerComponent('securitySchemes', 'Bot', {
    type: 'apiKey',
    in: 'header',
    name: 'Authorization',
    description:
        '`Bot <apiKey>`. On the user routes, add `X-Acting-Discord-User: <discord id>` to act as the account that Discord identity is linked to.',
})

_app.doc('/api/docs/openapi.json', (c) => ({
    openapi: '3.0.0',
    info: {
        title: 'StudySuite API',
        version: '1.0.0',
        description: 'API for the StudySuite application',
    },
    servers: [{ url: new URL(c.req.url).origin }],
}))

_app.get('/api/docs', swaggerUI({ url: '/api/docs/openapi.json' }))

_app.onError((err, c) => {
    console.error(err)
    return c.json({ error: { code: 'INTERNAL_ERROR', message: 'Internal server error' } }, 500)
})

const app = _app
    .use('*', cors({ origin: config.server.corsOrigin }))
    // Everything the browser reaches lives under /api, so nginx needs a single
    // proxy rule and the SPA owns every other path.
    .route(
        '/api',
        new OpenAPIHono()
            .get('/health', (c) => c.json({ status: 'ok' }))
            .route('/config', configController)
            .route('/auth', authController)
            .route('/events', eventsController)
            .route('/teachers', teachersController)
            .route('/rooms', roomsController)
            .route('/groups', groupsController)
            .route('/assignments', assignmentsController)
            .route('/push', pushController)
            .route('/reminders', remindersController)
            .route('/bot', botController)
            // Calendar clients key off the .ics suffix, so it is part of the path.
            .route('/calendar.ics', calendarController)
            // The embed image of a shared planning link.
            .route('/og', ogController),
    )
    // Transitional: Discord may still call back on the pre-/api path until the
    // developer portal entry is updated. Remove once that is done. The plain
    // Hono wrapper keeps the alias serving while leaving it out of the OpenAPI
    // document, because `route` only merges the registry of an OpenAPIHono, so the
    // spec advertises each auth route once, under /api.
    .route('/auth', new Hono().route('/', authController))
    .route(
        '/api/admin',
        new OpenAPIHono()
            .route('/users', adminUsersController)
            .route('/guilds', adminGuildsController)
            .route('/iut-mappings', adminIutMappingsController)
            .route('/events', adminEventsController),
    )

// Every other GET is a page: nginx sends here whatever is not a file. Registered
// on `_app` after the typed chain, so it stays out of AppType and only catches
// what no route above matched.
_app.get(
    '*',
    config.ssr
        ? createSsrHandler({
              siteUrl: config.ssr.siteUrl,
              webOrigin: config.ssr.webOrigin,
              bundlePath: config.ssr.bundlePath,
              loadGroups: () => listGroups(true),
          })
        : ssrDisabled,
)

// The course-reminder ticker. Lives in the api rather than a service of its
// own because it needs exactly what the api already has: the database and a
// route off the host (the `frontend` network is not internal, which is what
// lets the Discord and IUT token exchanges work). A no-op without VAPID keys.
startReminderTick()
// Its Discord twin: hands due DMs to the bot over its SSE stream. A no-op
// without bot keys.
startDiscordReminderTick()

export type AppType = typeof app

export default {
    port: config.server.port,
    fetch: app.fetch,
}
