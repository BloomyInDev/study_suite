/**
 * Set by the service worker (sw/sw.ts) on an answer it took from its cache because
 * the network did not answer. A module of its own: both sides import it.
 */
export const FROM_CACHE_HEADER = 'x-from-cache'
