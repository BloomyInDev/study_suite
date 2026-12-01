<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { parseInstant, toParisOffsetIso } from '@studysuite/shared/time'
import { API_URL } from '../../lib/api-url'
import { authHeaders } from '../../lib/auth-headers.js'
import { formatShortDay, formatTime } from '../../lib/date.js'
import { groupLabel } from '../../lib/group-label.js'
import { useGroupsStore } from '../../stores/groups.js'
import { useNotificationsStore } from '../../stores/notifications.js'

interface ManualEvent {
    id: string
    title: string
    startDate: string
    endDate: string
    color: string | null
    rooms: { id: string; name: string }[]
    groups: { id: string; internalName: string; displayName: string | null }[]
}

const groups = useGroupsStore()
const notifs = useNotificationsStore()

const items = ref<ManualEvent[]>([])
const rooms = ref<{ id: string; name: string }[]>([])
const loading = ref(false)
const saving = ref(false)
const deleting = ref<string | null>(null)

const dialog = ref(false)
const editingId = ref<string | null>(null)
// `datetime-local` values: a Paris wall-clock hour with no offset, which
// `parseInstant` reads in Paris whatever the browser's timezone.
const form = reactive({
    title: '',
    start: '',
    end: '',
    groupIds: [] as string[],
    roomIds: [] as string[],
    color: '',
})

const groupChoices = computed(() =>
    groups.allGroups.map((g) => ({ title: groupLabel(g), value: g.id })),
)
const roomChoices = computed(() => rooms.value.map((r) => ({ title: r.name, value: r.id })))

const startInstant = computed(() => parseInstant(form.start))
const endInstant = computed(() => parseInstant(form.end))
const datesValid = computed(
    () => !!startInstant.value && !!endInstant.value && endInstant.value > startInstant.value,
)
const canSubmit = computed(
    () => form.title.trim().length > 0 && form.groupIds.length > 0 && datesValid.value,
)

/** `2026-12-03T16:30`, the Paris reading `datetime-local` wants. */
const toInputValue = (iso: string) => toParisOffsetIso(new Date(iso)).slice(0, 16)

function openCreate() {
    editingId.value = null
    Object.assign(form, { title: '', start: '', end: '', groupIds: [], roomIds: [], color: '' })
    dialog.value = true
}

function openEdit(ev: ManualEvent) {
    editingId.value = ev.id
    Object.assign(form, {
        title: ev.title,
        start: toInputValue(ev.startDate),
        end: toInputValue(ev.endDate),
        groupIds: ev.groups.map((g) => g.id),
        roomIds: ev.rooms.map((r) => r.id),
        color: ev.color ?? '',
    })
    dialog.value = true
}

function describeSpan(ev: ManualEvent): string {
    const start = new Date(ev.startDate)
    const end = new Date(ev.endDate)
    const sameDay = formatShortDay(start) === formatShortDay(end)
    return sameDay
        ? `${formatShortDay(start)} ${formatTime(start)} – ${formatTime(end)}`
        : `${formatShortDay(start)} ${formatTime(start)} – ${formatShortDay(end)} ${formatTime(end)}`
}

async function fetchEvents() {
    loading.value = true
    try {
        const res = await fetch(`${API_URL}/api/admin/events`, { headers: authHeaders() })
        if (!res.ok) {
            notifs.error('Impossible de charger les événements')
            return
        }
        items.value = ((await res.json()) as { data: ManualEvent[] }).data
    } finally {
        loading.value = false
    }
}

async function fetchRooms() {
    const res = await fetch(`${API_URL}/api/rooms`, { headers: authHeaders() })
    if (res.ok) rooms.value = ((await res.json()) as { data: { id: string; name: string }[] }).data
}

async function save() {
    if (!canSubmit.value) return
    saving.value = true
    try {
        const id = editingId.value
        const res = await fetch(`${API_URL}/api/admin/events${id ? `/${id}` : ''}`, {
            method: id ? 'PUT' : 'POST',
            headers: { ...authHeaders(), 'Content-Type': 'application/json' },
            body: JSON.stringify({
                title: form.title.trim(),
                startDate: startInstant.value!.toISOString(),
                endDate: endInstant.value!.toISOString(),
                groupIds: form.groupIds,
                roomIds: form.roomIds,
                color: form.color || null,
            }),
        })
        if (!res.ok) {
            notifs.error("Impossible d'enregistrer l'événement")
            return
        }
        notifs.success(id ? 'Événement modifié' : 'Événement ajouté')
        dialog.value = false
        await fetchEvents()
    } finally {
        saving.value = false
    }
}

async function remove(id: string) {
    deleting.value = id
    try {
        const res = await fetch(`${API_URL}/api/admin/events/${id}`, {
            method: 'DELETE',
            headers: authHeaders(),
        })
        if (!res.ok) {
            notifs.error("Impossible de supprimer l'événement")
            return
        }
        await fetchEvents()
    } finally {
        deleting.value = null
    }
}

onMounted(() => {
    void fetchEvents()
    void fetchRooms()
    void groups.fetchAll()
})
</script>

<template>
    <v-container>
        <div class="d-flex align-center mb-1">
            <div class="text-h6">Événements</div>
            <v-spacer />
            <v-btn color="primary" variant="flat" prepend-icon="mdi-plus" @click="openCreate">
                Ajouter
            </v-btn>
        </div>
        <div class="text-body-2 text-medium-emphasis mb-4">
            Les événements ajoutés à la main (Nuit de l'Info, Code Game Jam...) apparaissent dans le
            planning des groupes choisis, comme un cours. Les scrapers n'y touchent pas. Le planning
            affiche 7h à 20h&nbsp;: coupe un événement de nuit en deux, l'un jusqu'à 23h59, l'autre
            à partir de 0h00.
        </div>

        <v-progress-linear v-if="loading" indeterminate class="mb-3" />

        <div v-if="!loading && items.length === 0" class="text-medium-emphasis">
            Aucun événement ajouté.
        </div>

        <v-table v-else-if="items.length > 0" density="compact">
            <thead>
                <tr>
                    <th>Titre</th>
                    <th>Quand</th>
                    <th>Groupes</th>
                    <th>Salles</th>
                    <th></th>
                </tr>
            </thead>
            <tbody>
                <tr v-for="ev in items" :key="ev.id">
                    <td>
                        <span
                            v-if="ev.color"
                            class="swatch mr-2"
                            :style="{ backgroundColor: ev.color }"
                        />{{ ev.title }}
                    </td>
                    <td>{{ describeSpan(ev) }}</td>
                    <td>{{ ev.groups.map((g) => groupLabel(g)).join(', ') }}</td>
                    <td>{{ ev.rooms.map((r) => r.name).join(', ') || '—' }}</td>
                    <td class="text-right text-no-wrap">
                        <v-btn
                            icon="mdi-pencil"
                            size="x-small"
                            variant="text"
                            @click="openEdit(ev)"
                        />
                        <v-btn
                            icon="mdi-delete"
                            size="x-small"
                            variant="text"
                            color="error"
                            :loading="deleting === ev.id"
                            @click="remove(ev.id)"
                        />
                    </td>
                </tr>
            </tbody>
        </v-table>

        <v-dialog v-model="dialog" max-width="560">
            <v-card :title="editingId ? 'Modifier l\'événement' : 'Nouvel événement'">
                <v-card-text class="d-flex flex-column ga-3">
                    <v-text-field
                        v-model="form.title"
                        label="Titre"
                        placeholder="Nuit de l'Info"
                        density="compact"
                        variant="outlined"
                        hide-details
                    />
                    <div class="d-flex ga-3 flex-wrap">
                        <v-text-field
                            v-model="form.start"
                            type="datetime-local"
                            label="Début"
                            density="compact"
                            variant="outlined"
                            hide-details
                            style="min-width: 200px"
                        />
                        <v-text-field
                            v-model="form.end"
                            type="datetime-local"
                            label="Fin"
                            density="compact"
                            variant="outlined"
                            style="min-width: 200px"
                            :error-messages="
                                form.start && form.end && !datesValid
                                    ? 'La fin doit suivre le début'
                                    : []
                            "
                            :hide-details="!form.start || !form.end || datesValid"
                        />
                    </div>
                    <v-autocomplete
                        v-model="form.groupIds"
                        :items="groupChoices"
                        label="Groupes"
                        hint="Un groupe d'année touche toutes ses classes"
                        persistent-hint
                        multiple
                        chips
                        closable-chips
                        density="compact"
                        variant="outlined"
                    />
                    <v-autocomplete
                        v-model="form.roomIds"
                        :items="roomChoices"
                        label="Salles (facultatif)"
                        multiple
                        chips
                        closable-chips
                        density="compact"
                        variant="outlined"
                        hide-details
                    />
                    <div class="d-flex align-center ga-3">
                        <span class="text-body-2">Couleur</span>
                        <input v-model="form.color" type="color" aria-label="Couleur" />
                        <v-btn
                            v-if="form.color"
                            size="small"
                            variant="text"
                            @click="form.color = ''"
                        >
                            Aucune
                        </v-btn>
                    </div>
                </v-card-text>
                <v-card-actions>
                    <v-spacer />
                    <v-btn variant="text" @click="dialog = false">Annuler</v-btn>
                    <v-btn
                        color="primary"
                        variant="flat"
                        :loading="saving"
                        :disabled="!canSubmit"
                        @click="save"
                    >
                        Enregistrer
                    </v-btn>
                </v-card-actions>
            </v-card>
        </v-dialog>
    </v-container>
</template>

<style scoped>
.swatch {
    display: inline-block;
    width: 10px;
    height: 10px;
    border-radius: 50%;
    vertical-align: middle;
}
</style>
