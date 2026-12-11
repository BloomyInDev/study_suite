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
