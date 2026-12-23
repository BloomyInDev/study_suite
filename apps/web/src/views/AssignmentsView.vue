<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import {
    mdiAccountEdit,
    mdiCalendarArrowRight,
    mdiCheckCircleOutline,
    mdiClockAlert,
    mdiHistory,
    mdiMagnify,
    mdiPlus,
} from '@mdi/js'
import { useAuthStore } from '../stores/auth.js'
import { useAssignmentsStore } from '../stores/assignments.js'
import { useConnectionStore } from '../stores/connection.js'
import { parisDayEnd, parisDayStart } from '../lib/date.js'
import AssignmentCard from '../components/AssignmentCard.vue'

const auth = useAuthStore()
const store = useAssignmentsStore()
const connection = useConnectionStore()
const showCompleted = ref(false)
const search = ref('')
/** A linked teacher's list holds their classes' homework, by anyone: narrow it to their own posts. */
const onlyMine = ref(false)

const assignments = computed(() => store.items)
const loading = computed(() => store.loading)

const now = new Date()
const todayStart = parisDayStart(now).getTime()
const todayEnd = parisDayEnd(now).getTime()

const filtered = computed(() => {
    const q = search.value.trim().toLowerCase()
    const mine =
        onlyMine.value && auth.ownTeacherId
            ? assignments.value.filter((a) => a.createdBy?.id === auth.user?.id)
            : assignments.value
    if (!q) return mine
    return mine.filter(
        (a) =>
            a.title.toLowerCase().includes(q) ||
            (a.subject ?? '').toLowerCase().includes(q) ||
            (a.description ?? '').toLowerCase().includes(q),
    )
})

const upcoming = computed(() =>
    filtered.value.filter((a) => new Date(a.dueDate).getTime() >= todayEnd),
)
const today = computed(() =>
    filtered.value.filter((a) => {
        const t = new Date(a.dueDate).getTime()
        return t >= todayStart && t < todayEnd
    }),
)
const past = computed(() =>
    filtered.value.filter((a) => new Date(a.dueDate).getTime() < todayStart && !a.completedByMe),
)
const completedPast = computed(() =>
    filtered.value.filter((a) => new Date(a.dueDate).getTime() < todayStart && a.completedByMe),
)

// The store loads at startup and follows the groups; this only refreshes it
// when the page is opened, since homework may have been added from elsewhere.
onMounted(() => void store.load())
</script>

<template>
    <v-container fluid class="pa-4">
        <div class="d-flex align-center mb-3">
            <div class="text-h6">Devoirs</div>
            <v-spacer />
            <v-btn
                color="primary"
                variant="tonal"
                :prepend-icon="mdiPlus"
                size="small"
                @click="store.openCreate()"
            >
                Nouveau
            </v-btn>
        </div>

        <div class="d-flex align-center ga-4 mb-4">
            <v-text-field
                v-model="search"
                :prepend-inner-icon="mdiMagnify"
                placeholder="Rechercher…"
                variant="outlined"
                density="compact"
                hide-details
                clearable
                class="flex-grow-1"
            />
            <v-chip
                v-if="auth.ownTeacherId"
                :variant="onlyMine ? 'flat' : 'outlined'"
                :color="onlyMine ? 'primary' : undefined"
                :prepend-icon="mdiAccountEdit"
                class="flex-shrink-0"
                @click="onlyMine = !onlyMine"
            >
                Les miens
            </v-chip>
            <v-switch
                v-model="showCompleted"
                label="Complétés"
                color="success"
                density="compact"
                hide-details
                class="flex-shrink-0 mt-0"
                style="margin-bottom: 0"
            />
        </div>

        <v-progress-linear v-if="loading" indeterminate color="primary" class="mb-4" />

        <template v-if="!loading">
            <v-alert v-if="store.unavailable" type="warning" variant="tonal">
                Devoirs indisponibles {{ connection.online ? "pour l'instant" : 'hors ligne' }}.
            </v-alert>
            <template v-else-if="assignments.length === 0">
                <v-alert type="info" variant="tonal">{{
                    auth.isTeacher
                        ? 'Aucun devoir pour le moment.'
                        : 'Aucun devoir pour vos groupes.'
                }}</v-alert>
            </template>

            <template v-else>
                <template v-if="showCompleted && completedPast.length > 0">
                    <div class="text-subtitle-2 text-success mb-1">
                        <v-icon size="16" color="success">{{ mdiCheckCircleOutline }}</v-icon>
                        Complétés ({{ completedPast.length }})
                    </div>
                    <v-list density="compact" class="mb-3">
                        <AssignmentCard
                            v-for="a in completedPast"
                            :key="a.id"
                            :assignment="a"
                            @click="store.openDetail(a)"
                            @toggle="store.toggleDone(a, $event)"
                        />
                    </v-list>
                </template>

                <template v-if="past.length > 0">
                    <div class="text-subtitle-2 text-medium-emphasis mb-1">
                        <v-icon size="16">{{ mdiHistory }}</v-icon>
                        Passés ({{ past.length }})
                    </div>
                    <v-list density="compact" class="mb-3">
                        <AssignmentCard
                            v-for="a in past"
                            :key="a.id"
                            :assignment="a"
                            @click="store.openDetail(a)"
                            @toggle="store.toggleDone(a, $event)"
                        />
                    </v-list>
                </template>

                <template v-if="today.length > 0">
                    <div class="text-subtitle-2 text-warning mb-1">
                        <v-icon size="16" color="warning">{{ mdiClockAlert }}</v-icon>
                        Aujourd'hui ({{ today.length }})
                    </div>
                    <v-list density="compact" class="mb-3">
                        <AssignmentCard
                            v-for="a in today"
                            :key="a.id"
                            :assignment="a"
                            @click="store.openDetail(a)"
                            @toggle="store.toggleDone(a, $event)"
                        />
                    </v-list>
                </template>

                <template v-if="upcoming.length > 0">
                    <div class="text-subtitle-2 mb-1">
                        <v-icon size="16">{{ mdiCalendarArrowRight }}</v-icon>
                        À venir ({{ upcoming.length }})
                    </div>
                    <v-list density="compact">
                        <AssignmentCard
                            v-for="a in upcoming"
                            :key="a.id"
                            :assignment="a"
                            @click="store.openDetail(a)"
                            @toggle="store.toggleDone(a, $event)"
                        />
                    </v-list>
                </template>
            </template>
        </template>
    </v-container>
</template>
