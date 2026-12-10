import { ref } from 'vue'
import { API_URL } from './api-url'
import { authHeaders } from './auth-headers.js'
import type { Group } from './types.js'
import type { AuthUser } from '../stores/auth.js'

/**
 * A student's own class, shared by the dialog that asks for it after sign-in
 * and the profile page that changes it.
 */

/** Saves the class in use. Returns the updated profile. */
export async function saveMyStudentGroup(studentGroupId: string): Promise<AuthUser> {
    const res = await fetch(`${API_URL}/api/auth/me/student-group`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify({ studentGroupId }),
    })
    if (!res.ok) throw new Error(`PATCH /api/auth/me/student-group answered ${res.status}`)
    const body = (await res.json()) as { data: AuthUser }
    return body.data
}

export interface GroupBelow {
    group: Group
    /** Edges from the starting group, hidden ones included. */
    depth: number
}

/**
 * Every visible group under `rootId`, at its shallowest depth, in tree order.
 * Hidden groups are walked through but not listed: a promo's TD groups hang off
 * a hidden semester, and `G2` is hidden because it does not exist this year.
 */
export function visibleGroupsBelow(rootId: string, all: readonly Group[]): GroupBelow[] {
    const byId = new Map(all.map((g) => [g.id, g]))
    const depthOf = new Map<string, number>([[rootId, 0]])
    const order: string[] = []
    const queue = [rootId]
    while (queue.length) {
        const id = queue.shift()!
        const depth = depthOf.get(id)!
        for (const child of byId.get(id)?.children ?? []) {
            if (depthOf.has(child.id)) continue
            depthOf.set(child.id, depth + 1)
            order.push(child.id)
            queue.push(child.id)
        }
    }
    return order
        .map((id) => ({ group: byId.get(id), depth: depthOf.get(id)! }))
        .filter((x): x is GroupBelow => !!x.group && !x.group.hidden)
}

/**
 * Whether a class is too wide to be a timetable: a TD group lies at least two
 * levels down (promo, hidden semester, TD group). A TD group whose half groups
 * sit one level down is precise enough, so its students are not asked.
 */
export function isTooWide(below: readonly GroupBelow[]): boolean {
    return below.some((b) => b.depth >= 2)
}

/** How long "Plus tard" keeps the dialog shut. */
export const SNOOZE_MS = 7 * 24 * 60 * 60 * 1000
const SNOOZE_KEY = 'study_suite_group_prompt_snoozed'

/**
 * When each account in this browser last answered "Plus tard", as epoch ms.
 * Per account, since a shared computer can hold several. Reactive so the
 * dialog shuts at once.
 */
export const snoozedAt = ref<Record<string, number>>({})

/** Reads the answers from storage. Client only: the server render has none. */
export function loadSnoozes() {
    try {
        const parsed: unknown = JSON.parse(localStorage.getItem(SNOOZE_KEY) ?? '{}')
        snoozedAt.value =
            parsed && typeof parsed === 'object' ? (parsed as Record<string, number>) : {}
    } catch {
        snoozedAt.value = {}
    }
}

export function snooze(userId: string) {
    snoozedAt.value = { ...snoozedAt.value, [userId]: Date.now() }
    try {
        localStorage.setItem(SNOOZE_KEY, JSON.stringify(snoozedAt.value))
    } catch {
        // Storage blocked: the answer holds for this page only.
    }
}

export function isSnoozed(userId: string, now = Date.now()): boolean {
    const at = snoozedAt.value[userId]
    return typeof at === 'number' && now - at < SNOOZE_MS
}
