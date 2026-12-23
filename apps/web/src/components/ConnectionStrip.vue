<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { mdiAlert, mdiCloudOffOutline } from '@mdi/js'
import { formatShortDay, formatTime, toIsoDateString } from '../lib/date.js'
import { useConnectionStore } from '../stores/connection.js'

/** Past this age, a timetable has likely changed since: the strip turns orange. */
const OLD_MS = 24 * 3_600_000

const connection = useConnectionStore()

const now = ref(Date.now())
let tick: ReturnType<typeof setInterval> | null = null
// The server render is always online. Client only, or hydration would differ.
const mounted = ref(false)
onMounted(() => {
    mounted.value = true
    tick = setInterval(() => (now.value = Date.now()), 60_000)
})
onUnmounted(() => {
    if (tick) clearInterval(tick)
})

const visible = computed(
    () => mounted.value && (!connection.online || connection.serverUnreachable),
)
const old = computed(() => connection.dataFrom !== null && now.value - connection.dataFrom > OLD_MS)
const text = computed(() => {
    const why = connection.online ? 'Serveur injoignable' : 'Hors ligne'
    if (connection.dataFrom === null) return why
    const from = new Date(connection.dataFrom)
    const today = toIsoDateString(from) === toIsoDateString(new Date(now.value))
    return `${why} · données ${today ? 'de' : `du ${formatShortDay(from)} à`} ${formatTime(from)}`
})
</script>

<template>
    <v-sheet
        v-if="visible"
        role="status"
        :color="old ? 'warning' : 'grey-darken-3'"
        class="connection-strip d-flex align-center ga-2 px-4 py-2 text-body-2"
    >
        <v-icon size="18">{{ old ? mdiAlert : mdiCloudOffOutline }}</v-icon>
        {{ text }}
    </v-sheet>
</template>

<style scoped>
/* Under the toolbar, and it stays there while the page scrolls. */
.connection-strip {
    position: sticky;
    top: var(--v-layout-top);
    z-index: 1004;
}
</style>
