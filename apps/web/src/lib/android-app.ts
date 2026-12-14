/**
 * The Android app (dev.bastienluben.studysuite) shows this site in a WebView and
 * adds `window.studySuiteNative` to it, a channel that only accepts this origin.
 * It does not exist in a browser, so everything here is a no-op there.
 *
 * Messages are JSON with a `type`. The app also sends `auth` messages from its own
 * injected script; see WebAppScreen.kt in the Android project.
 */
interface NativeBridge {
    postMessage(message: string): void
    addEventListener(type: 'message', listener: (e: MessageEvent<string>) => void): void
    removeEventListener(type: 'message', listener: (e: MessageEvent<string>) => void): void
}

function bridge(): NativeBridge | undefined {
    if (import.meta.env.SSR) return undefined
    return (window as unknown as { studySuiteNative?: NativeBridge }).studySuiteNative
}

/** Whether this page runs inside the Android app. False during SSR: read it after mount. */
export function inAndroidApp(): boolean {
    return bridge() !== undefined
}

/** Opens the app's native settings screen (notifications and the rest). */
export function openAppSettings(): void {
    bridge()?.postMessage(JSON.stringify({ type: 'openSettings' }))
}

/**
 * Tells the app the client render is on screen: until then it keeps its splash up,
 * so the pre-rendered page (always light and signed out) never flashes before it.
 */
export function notifyAppReady(): void {
    bridge()?.postMessage(JSON.stringify({ type: 'ready' }))
}

/** How long the app gets to answer. It reads one small file: past this, it is not going to. */
const REPLY_TIMEOUT_MS = 500

/**
 * Asks the app for the timetable it keeps for its course pill, as the JSON it
 * stored (see lib/native-planning.ts). Null in a browser, before the app's first
 * sync, and from a version of the app that does not know the message.
 */
export function requestPlanning(): Promise<unknown> {
    const native = bridge()
    if (!native) return Promise.resolve(null)
    return new Promise((resolve) => {
        const finish = (planning: unknown) => {
            clearTimeout(timer)
            native.removeEventListener('message', onMessage)
            resolve(planning)
        }
        const onMessage = (e: MessageEvent<string>) => {
            const message = JSON.parse(e.data) as { type?: string; planning?: unknown }
            if (message.type === 'planning') finish(message.planning ?? null)
        }
        const timer = setTimeout(() => finish(null), REPLY_TIMEOUT_MS)
        native.addEventListener('message', onMessage)
        native.postMessage(JSON.stringify({ type: 'getPlanning' }))
    })
}
