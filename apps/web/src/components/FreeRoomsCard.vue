<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { backend } from '../lib/api.js'
import { useConnectionStore } from '../stores/connection.js'
import { useEventsStore } from '../stores/events.js'
import type { Event, Room } from '../lib/types.js'
import { formatTime } from '../lib/date.js'

const eventsStore = useEventsStore()
const connection = useConnectionStore()

const rooms = ref<Room[]>([])
const events = ref<Event[]>([])
const loading = ref(true)
const failed = ref(false)
// Ticking, so the list does not keep showing rooms whose next class has since
// started.
const now = ref(new Date())
let tick: ReturnType<typeof setInterval> | null = null

// Online "rooms" are not somewhere you can go and sit.
const isPhysical = (name: string) => !/en ligne|distanciel|\bCEL\b/i.test(name)

async function load() {
    try {
        const [roomsRes, dayEvents] = await Promise.all([
            backend.api.rooms.$get(),
            // Every group's events: occupancy is not about the user's own classes.
            eventsStore.fetchDayEvents(new Date(), []),
        ])
        // A stale token gets a 401 here, whose body has no `data`; the card
        // then shows no free rooms instead of throwing.
        if (roomsRes.ok) rooms.value = (await roomsRes.json()).data
        events.value = dayEvents
        failed.value = false
    } catch {
        failed.value = true
    } finally {
        loading.value = false
    }
}

watch(
    () => connection.retries,
    () => void load(),
)

onMounted(() => {
    void load()
    tick = setInterval(() => {
        now.value = new Date()
    }, 60_000)
})

onUnmounted(() => {
    if (tick) clearInterval(tick)
})

interface FreeRoom {
    room: Room
    /** When the next class starts there, or null if it stays free all day. */
    until: Date | null
}

const free = computed<FreeRoom[]>(() => {
    const t = now.value
    const result: FreeRoom[] = []

    for (const room of rooms.value) {
        if (!isPhysical(room.name)) continue
        const booked = events.value.filter((e) => e.rooms.some((r) => r.id === room.id))
        if (booked.some((e) => e.start <= t && e.end > t)) continue

        const upcoming = booked
            .filter((e) => e.start > t)
            .sort((a, b) => a.start.getTime() - b.start.getTime())
        result.push({ room, until: upcoming[0]?.start ?? null })
    }

    // Free for the longest first.
    return result.sort(
        (a, b) => (b.until?.getTime() ?? Infinity) - (a.until?.getTime() ?? Infinity),
    )
})

const hhmm = (d: Date) => formatTime(d).replace(':', 'h')
</script>

<template>
    <v-card>
        <v-card-item>
            <template #prepend>
                <v-icon color="primary" size="32">mdi-door-open</v-icon>
            </template>
            <v-card-title>Salles libres</v-card-title>
            <v-card-subtitle>maintenant — {{ hhmm(now) }}</v-card-subtitle>
        </v-card-item>

        <v-card-text v-if="loading" class="text-center py-6">
            <v-progress-circular indeterminate color="primary" size="32" />
        </v-card-text>

        <v-card-text v-else-if="failed && free.length === 0" class="text-medium-emphasis">
            Indisponibles {{ connection.online ? "pour l'instant" : 'hors ligne' }}.
        </v-card-text>

        <v-card-text v-else-if="free.length === 0" class="text-medium-emphasis">
            Aucune salle libre pour le moment.
        </v-card-text>

        <v-list v-else density="compact" max-height="260" class="overflow-y-auto">
            <v-list-item v-for="{ room, until } in free" :key="room.id">
                <v-list-item-title>{{ room.name }}</v-list-item-title>
                <template #append>
                    <span class="text-caption text-medium-emphasis">
                        {{ until ? `jusqu'à ${hhmm(until)}` : 'reste de la journée' }}
                    </span>
                </template>
            </v-list-item>
        </v-list>
    </v-card>
</template>
