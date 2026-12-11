/**
 * Registers the service worker (sw/sw.ts, served as /sw.js) on every load, for
 * everyone: it is what makes the planning work offline. lib/push.ts registers
 * the same URL for reminders, which hands back this same registration.
 *
 * `update()` on each load asks the server for the worker right away instead of
 * waiting for the browser's own check, so a deploy's worker (which drops the
 * previous build's files) is in place by the next navigation.
 */
export function registerServiceWorker(): void {
    if (import.meta.env.SSR || !('serviceWorker' in navigator)) return
    navigator.serviceWorker
        .register('/sw.js', { scope: '/' })
        .then((registration) => registration.update())
        .catch(() => {})
}

/**
 * Drops the planning the worker kept for offline use (cache `api` in sw/sw.ts),
 * so the next person on this browser does not see it.
 */
export function clearOfflineData(): void {
    if (import.meta.env.SSR || typeof caches === 'undefined') return
    void caches.delete('api')
}
