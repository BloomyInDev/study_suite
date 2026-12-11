import type { InjectionKey, Ref } from 'vue'

/**
 * A course to open on arrival, from the planning's `?event=<id>`: the Android
 * app's course pill links there. The view that reads the query provides it; the
 * first calendar card with that id opens its dialog and sets it back to null.
 */
export const LINKED_EVENT: InjectionKey<Ref<string | null>> = Symbol('linkedEvent')
