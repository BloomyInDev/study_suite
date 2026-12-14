import { defineStore } from 'pinia'
import { computed, onScopeDispose, ref, shallowReactive, watch } from 'vue'
import type { WeekAnswer } from '../lib/types.js'

const RETRY_MS = 60_000

/**
 * Whether the browser has a network, and how old the timetables on screen are:
 * what `ConnectionStrip.vue` tells the user.
 *
 * `navigator.onLine` counts a VPN as a network, which it stays in airplane mode.
 * The Android app corrects it (RealNetwork.kt over there), and then fails every
 * request at once, so a page never waits for a network that is not there.
 */
export const useConnectionStore = defineStore('connection', () => {
    const online = ref(import.meta.env.SSR ? true : navigator.onLine)
    /** Goes up when it is worth loading again what is on screen: watch it to do so. */
    const retries = ref(0)
    if (!import.meta.env.SSR) {
        window.addEventListener('offline', () => (online.value = false))
        window.addEventListener('online', () => {
            if (online.value) return
            online.value = true
            retries.value++
        })
    }

    const shown = shallowReactive(new Map<symbol, WeekAnswer>())

    /** Whether something on screen is a copy the server could not be asked to confirm. */
    const serverUnreachable = computed(
        () => online.value && [...shown.values()].some((answer) => answer.stale),
    )

    // Nothing announces a server that is back, unlike a network.
    watch(serverUnreachable, (unreachable, _, onCleanup) => {
        if (!unreachable) return
        const timer = setInterval(() => retries.value++, RETRY_MS)
        onCleanup(() => clearInterval(timer))
    })

    /** When the server sent the oldest timetable on screen, in epoch ms. */
    const dataFrom = computed(() => {
        const times = [...shown.values()].flatMap((answer) => answer.answeredAt ?? [])
        return times.length > 0 ? Math.min(...times) : null
    })

    return { online, retries, shown, serverUnreachable, dataFrom }
})

/** Counts a component's timetable in the age the strip gives, for as long as it is mounted. */
export function reportShown(answer: () => WeekAnswer | null): void {
    if (import.meta.env.SSR) return
    const { shown } = useConnectionStore()
    const key = Symbol()
    watch(
        answer,
        (value) => {
            if (value) shown.set(key, value)
            else shown.delete(key)
        },
        { immediate: true },
    )
    onScopeDispose(() => shown.delete(key))
}
