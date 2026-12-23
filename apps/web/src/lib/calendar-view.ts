import { computed, ref, watch, type Ref } from 'vue'

export type CalendarView = 'day' | 'week'
/** What the switch shows: a view the user picked, or `auto` for the screen's default. */
export type CalendarViewMode = CalendarView | 'auto'

/** A view the user picked, and whether the screen was a portrait phone then. */
type Pick = { view: CalendarView; portrait: boolean }

const KEY = 'study_suite_calendar_view'

function read(): Pick | null {
    try {
        const p = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<Pick> | null
        return (p?.view === 'day' || p?.view === 'week') && typeof p.portrait === 'boolean'
            ? { view: p.view, portrait: p.portrait }
            : null
    } catch {
        // Unreadable, or the bare 'day'/'week' saved before picks knew their
        // orientation: back to the default.
        return null
    }
}

/**
 * Whether the screen is a phone held upright, the one case where the week's
 * six columns are too narrow to read and the calendar shows one day unless
 * told otherwise. Not Vuetify's `mobile`, which is anything under 1280px: a
 * phone held sideways or in desktop mode, or a tablet, would be stuck on one
 * day.
 */
export const isPortraitPhone = (width: number, height: number): boolean =>
    width < 600 && height > width

/** A phone either way up: its short side is under 600px, as in `isPortraitPhone`. */
export const isPhone = (width: number, height: number): boolean => Math.min(width, height) < 600

/** Kept per browser and shared by every calendar. */
const picked = ref<Pick | null>(read())

watch(picked, (p) => {
    try {
        if (p) localStorage.setItem(KEY, JSON.stringify(p))
        else localStorage.removeItem(KEY)
    } catch {
        // Private mode: the choice lasts for this page load only.
    }
})

// Turning the phone drops the pick, so it lands on that orientation's default.
// A media query event and not a watch on the display size: that size starts at
// Vuetify's desktop default on the prerendered page, and the jump to the real
// one on load would drop every pick.
// The prerender has a window but no matchMedia.
if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    window.matchMedia('(orientation: portrait)').addEventListener('change', () => {
        picked.value = null
    })
}

/**
 * The calendar's view: one day on an upright phone and the week everywhere
 * else, unless the user picked one. A pick saved in the other orientation is
 * ignored on the next visit.
 */
export function useCalendarView(width: Ref<number>, height: Ref<number>) {
    const portrait = computed(() => isPortraitPhone(width.value, height.value))
    const mode = computed<CalendarViewMode>(() =>
        picked.value && picked.value.portrait === portrait.value ? picked.value.view : 'auto',
    )
    const view = computed<CalendarView>(() =>
        mode.value !== 'auto' ? mode.value : portrait.value ? 'day' : 'week',
    )
    const setMode = (m: CalendarViewMode) => {
        picked.value = m === 'auto' ? null : { view: m, portrait: portrait.value }
    }
    return { view, mode, setMode }
}
