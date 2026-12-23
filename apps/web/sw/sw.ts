/// <reference lib="webworker" />
/**
 * Study Suite's service worker: offline planning, and course reminders.
 *
 * Built by vite-plugin-pwa (injectManifest, see vite.config.ts) into /sw.js,
 * the URL the push subscriptions are already registered under.
 *
 * Being up to date wins over being fast. nginx rewrites `dist` at every
 * container start and a deploy changes every page, so nothing that can change is
 * served from the cache while the network answers:
 *
 * - Pages: network first, waiting up to NETWORK_TIMEOUT_S, then the copy saved
 *   on the last visit, or the home page as an app shell for a page never visited.
 * - /assets/: precached and served from the cache. Their names carry a content
 *   hash and fresh HTML names the new ones, so an old file is never picked.
 * - The api calls the planning needs: network first, the last answer kept for
 *   CACHED_DAYS. Homework, the account and push stay network only.
 *
 * A new build's worker takes over at once (skipWaiting, clientsClaim) and drops
 * the previous build's precache; the page asks for an update on every load
 * (lib/service-worker.ts).
 */
import { cleanupOutdatedCaches, precacheAndRoute } from 'workbox-precaching'
import { clientsClaim } from 'workbox-core'
import { registerRoute, setCatchHandler } from 'workbox-routing'
import { NetworkFirst } from 'workbox-strategies'
import { ExpirationPlugin } from 'workbox-expiration'
import { CacheableResponsePlugin } from 'workbox-cacheable-response'
import type { WorkboxPlugin } from 'workbox-core'
import { FROM_CACHE_HEADER } from '../src/lib/from-cache.js'

declare let self: ServiceWorkerGlobalScope

const NETWORK_TIMEOUT_S = 10
const CACHED_DAYS = 14

/** Also named in lib/service-worker.ts, which clears it on logout. */
const PAGES_CACHE = 'pages'
const API_CACHE = 'api'

self.skipWaiting()
clientsClaim()
cleanupOutdatedCaches()
precacheAndRoute(self.__WB_MANIFEST)

const onlyOk = new CacheableResponsePlugin({ statuses: [200] })

/** Lets the page tell a copy from the server's answer, and say so. */
const markCopies: WorkboxPlugin = {
    cachedResponseWillBeUsed: async ({ cachedResponse }) => {
        if (!cachedResponse) return cachedResponse
        const { status, statusText } = cachedResponse
        const headers = new Headers(cachedResponse.headers)
        headers.set(FROM_CACHE_HEADER, '1')
        return new Response(cachedResponse.body, { status, statusText, headers })
    },
}

const pages = new NetworkFirst({
    cacheName: PAGES_CACHE,
    networkTimeoutSeconds: NETWORK_TIMEOUT_S,
    plugins: [onlyOk, new ExpirationPlugin({ maxEntries: 30 })],
})
registerRoute(({ request }) => request.mode === 'navigate', pages)

// Read only, and only what the planning shows: its events, the groups and
// teachers it is filtered by, and the deployment's config.
const PLANNING_API = /^\/api\/(events|groups|teachers|rooms\/[^/]+\/events|config)(\/|$|\?)/
registerRoute(
    ({ url, request, sameOrigin }) =>
        sameOrigin && request.method === 'GET' && PLANNING_API.test(url.pathname + url.search),
    new NetworkFirst({
        cacheName: API_CACHE,
        networkTimeoutSeconds: NETWORK_TIMEOUT_S,
        plugins: [
            onlyOk,
            new ExpirationPlugin({ maxEntries: 100, maxAgeSeconds: CACHED_DAYS * 24 * 3600 }),
            markCopies,
        ],
    }),
)

// Offline on a page never visited: the home page boots the app, and the client
// router takes it from there.
setCatchHandler(async ({ request }) => {
    if (request.mode === 'navigate') {
        const shell = await caches.match('/', { cacheName: PAGES_CACHE, ignoreSearch: true })
        if (shell) return shell
    }
    return Response.error()
})

// The home page is in the cache from the first visit on, so offline works even
// if the next launch lands somewhere else.
self.addEventListener('install', (event) => {
    event.waitUntil(
        caches
            .open(PAGES_CACHE)
            .then((cache) => cache.add('/'))
            .catch(() => {}),
    )
})

// ---- Course reminders (web push) ----

interface PushPayload {
    title: string
    body: string
    url: string
    eventId: string
}

self.addEventListener('push', (event) => {
    // The api encrypts a JSON body (RFC 8291); the push service only ever saw a
    // blob it could not read. A push with no data is not ours, but showing
    // something is mandatory on several platforms: a worker that wakes and
    // stays silent gets its permission revoked.
    let payload: PushPayload = {
        title: 'Study Suite',
        body: 'Prochain cours',
        url: '/',
        eventId: 'unknown',
    }
    if (event.data) {
        try {
            payload = { ...payload, ...(event.data.json() as Partial<PushPayload>) }
        } catch {
            payload.body = event.data.text()
        }
    }

    event.waitUntil(
        self.registration.showNotification(payload.title, {
            body: payload.body,
            icon: '/icon-192.png',
            badge: '/icon-192.png',
            lang: 'fr',
            // One notification per course: a re-send replaces the banner rather
            // than stacking a second one.
            tag: `course-${payload.eventId}`,
            data: { url: payload.url || '/' },
        }),
    )
})

self.addEventListener('notificationclick', (event) => {
    event.notification.close()
    const target: string = event.notification.data?.url || '/'

    event.waitUntil(
        (async () => {
            const windows = await self.clients.matchAll({
                type: 'window',
                includeUncontrolled: true,
            })
            // Focus the app if it is already open somewhere; opening a second
            // tab on top of an existing one is the usual annoyance here.
            const open = windows.find((client) => client.url.startsWith(self.registration.scope))
            if (open) {
                await open.focus()
                await open.navigate(target).catch(() => {})
                return
            }
            await self.clients.openWindow(target)
        })(),
    )
})

/**
 * Chrome fires this when it rotates the subscription out from under us. The
 * page cannot fix it, and may not even be open, but it can be told to re-subscribe
 * the next time it runs, which `lib/push.ts` does on every load.
 */
self.addEventListener('pushsubscriptionchange', (event) => {
    ;(event as ExtendableEvent).waitUntil(
        (async () => {
            const clientList = await self.clients.matchAll({ includeUncontrolled: true })
            for (const client of clientList) client.postMessage({ type: 'resubscribe' })
        })(),
    )
})
