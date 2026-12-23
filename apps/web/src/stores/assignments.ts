import { defineStore } from 'pinia'
import { computed, ref, watch } from 'vue'
import { API_URL } from '../lib/api-url'
import { authFetch } from '../lib/auth-fetch.js'
import type { Assignment, Event } from '../lib/types.js'
import { useAdminModeStore } from './admin-mode.js'
import { useAuthStore } from './auth.js'
import { useConnectionStore } from './connection.js'
import { useGroupsStore } from './groups.js'
import { useNotificationsStore } from './notifications.js'

/**
 * The account's homework, held once for every page: `/homework` lists it, the
 * home page shows what is left to do, and the planning marks the courses it is
 * due at. One copy means a homework added from the planning, or ticked off on
 * the home page, shows everywhere without a refetch.
 *
 * Also owns the homework dialogs, mounted once by `AssignmentDialogs.vue` in
 * `App.vue`, so any component can open them without carrying its own copy.
 */
export const useAssignmentsStore = defineStore('assignments', () => {
    const auth = useAuthStore()
    const groups = useGroupsStore()
    const adminMode = useAdminModeStore()
    const notifs = useNotificationsStore()
    const connection = useConnectionStore()

    const items = ref<Assignment[]>([])
    const loading = ref(false)
    const failed = ref(false)
    /** Nothing to show because it could not be loaded, which is not having no homework. */
    const unavailable = computed(() => failed.value && items.value.length === 0)

    /** Whether there is anything to ask for: an account with a class, or a teacher. */
    const available = computed(
        () => auth.isAuthenticated && (auth.isTeacher || groups.effectiveGroupIds.length > 0),
    )

    // Everything the api's answer depends on. The ancestors join
    // effectiveGroupIds only once App.vue has loaded the group graph, and
    // admin mode widens the scope, so either change refetches.
    const scopeKey = computed(() =>
        available.value
            ? `${auth.user?.id}|${auth.isTeacher}|${adminMode.active}|${groups.effectiveGroupIds.join(',')}`
            : '',
    )

    // Bumped on every fetch, so a slower earlier answer cannot overwrite a newer one.
    let fetchSeq = 0

    async function load() {
        if (import.meta.env.SSR) return
        const seq = ++fetchSeq
        if (!available.value) {
            items.value = []
            return
        }
        // A teacher has no class of their own: naming no group asks the api for
        // everything they may read, every class for an unlinked teacher.
        const ids = auth.isTeacher ? [] : groups.effectiveGroupIds
        loading.value = true
        try {
            const params = new URLSearchParams(ids.length > 0 ? { groupIds: ids.join(',') } : {})
            const res = await authFetch(`${API_URL}/api/assignments?${params}`)
            if (!res.ok) throw new Error('fetch failed')
            const body = (await res.json()) as { data: Assignment[] }
            if (seq !== fetchSeq) return
            items.value = body.data
            failed.value = false
        } catch {
            if (seq !== fetchSeq) return
            failed.value = true
            // Offline, the strip under the toolbar says why already.
            if (connection.online) notifs.error('Erreur lors du chargement des devoirs')
        } finally {
            if (seq === fetchSeq) loading.value = false
        }
    }

    // Immediate: App.vue creates the store at startup, which is the first load.
    watch(scopeKey, () => void load(), { immediate: true })
    watch(
        () => connection.retries,
        () => void load(),
    )

    /** Homework due at each course, by event id. */
    const byEvent = computed(() => {
        const map = new Map<string, Assignment[]>()
        for (const a of items.value) {
            if (!a.event) continue
            map.set(a.event.id, [...(map.get(a.event.id) ?? []), a])
        }
        return map
    })

    function forEvent(eventId: string): Assignment[] {
        return byEvent.value.get(eventId) ?? []
    }

    function upsert(a: Assignment) {
        const next = items.value.filter((x) => x.id !== a.id)
        next.push(a)
        items.value = next.sort(
            (x, y) => new Date(x.dueDate).getTime() - new Date(y.dueDate).getTime(),
        )
    }

    function remove(id: string) {
        items.value = items.value.filter((a) => a.id !== id)
    }

    async function toggleDone(a: Assignment, done: boolean) {
        try {
            const res = await authFetch(`${API_URL}/api/assignments/${a.id}/complete`, {
                method: done ? 'POST' : 'DELETE',
            })
            if (!res.ok) throw new Error('toggle failed')
            const body = (await res.json()) as {
                data: { completedByMe: boolean; completionCount: number }
            }
            const current = items.value.find((x) => x.id === a.id)
            if (current) upsert({ ...current, ...body.data })
        } catch {
            notifs.error('Erreur lors de la mise à jour')
        }
    }

    // The dialogs. `viewing` is looked up by id, so a toggle or an edit made
    // while it is open shows in it at once.
    const detailOpen = ref(false)
    const viewingId = ref<string | null>(null)
    const viewing = computed(() => items.value.find((a) => a.id === viewingId.value) ?? null)

    const formOpen = ref(false)
    const editing = ref<Assignment | null>(null)
    /** The course a new homework is being added from, when it is. */
    const fromEvent = ref<Event | null>(null)

    function openDetail(a: Assignment) {
        viewingId.value = a.id
        detailOpen.value = true
    }

    function openCreate(event: Event | null = null) {
        editing.value = null
        fromEvent.value = event
        formOpen.value = true
    }

    function openEdit(a: Assignment) {
        editing.value = a
        fromEvent.value = null
        detailOpen.value = false
        formOpen.value = true
    }

    return {
        items,
        loading,
        unavailable,
        available,
        load,
        forEvent,
        upsert,
        remove,
        toggleDone,
        detailOpen,
        viewing,
        formOpen,
        editing,
        fromEvent,
        openDetail,
        openCreate,
        openEdit,
    }
})
