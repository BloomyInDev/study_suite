<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { mdiAccountGroup } from '@mdi/js'
import { groupLabel } from '../lib/group-label.js'
import {
    isSnoozed,
    isTooWide,
    loadSnoozes,
    saveMyStudentGroup,
    snooze,
    visibleGroupsBelow,
} from '../lib/student-group.js'
import { useAuthStore } from '../stores/auth.js'
import { useGroupsStore } from '../stores/groups.js'
import { useNotificationsStore } from '../stores/notifications.js'

/**
 * Asks a student whose class is only their promo which TD group they are in.
 * An IUT sign-in knows the year but not the group, so those students land on
 * the promo and see only its lectures. "Plus tard" asks again after 7 days, in
 * this browser. The profile page changes the answer later.
 */
const auth = useAuthStore()
const groups = useGroupsStore()
const notifs = useNotificationsStore()

// Client only: the server render has no account and no localStorage.
const mounted = ref(false)
onMounted(() => {
    loadSnoozes()
    mounted.value = true
})

const current = computed(() => groups.allGroups.find((g) => g.id === auth.user?.studentGroupId))
const below = computed(() =>
    current.value ? visibleGroupsBelow(current.value.id, groups.allGroups) : [],
)

const open = computed(
    () =>
        mounted.value &&
        // The cached profile may predate an admin setting the group: only the
        // one auth.refresh() fetched says whether it is still the promo.
        auth.userFresh &&
        auth.isAuthenticated &&
        auth.isApproved &&
        auth.user?.role === 'student' &&
        !!current.value &&
        isTooWide(below.value) &&
        !isSnoozed(auth.user.id),
)

// Sorted on the scraped name: the labels put `S-Sète` before `S1`.
const choices = computed(() =>
    [...below.value]
        .sort((a, b) =>
            a.group.internalName.localeCompare(b.group.internalName, 'fr', { numeric: true }),
        )
        .map((b) => ({ title: groupLabel(b.group), value: b.group.id })),
)

const picked = ref<string | null>(null)
const saving = ref(false)

async function confirm() {
    if (!picked.value || !auth.token) return
    saving.value = true
    try {
        auth.setAuth(auth.token, await saveMyStudentGroup(picked.value))
        notifs.success('Votre emploi du temps est maintenant celui de votre groupe')
    } catch {
        notifs.error("Impossible d'enregistrer votre groupe")
    } finally {
        saving.value = false
    }
}

function later() {
    if (auth.user) snooze(auth.user.id)
}
</script>

<template>
    <v-dialog :model-value="open" max-width="480" persistent>
        <v-card>
            <v-card-title class="pt-4 px-4">Quel est votre groupe ?</v-card-title>
            <v-card-text class="px-4">
                <p class="text-body-2 mb-4">
                    Vous êtes en <strong>{{ current && groupLabel(current) }}</strong
                    >. Dites-nous votre groupe pour voir aussi vos TD et vos TP.
                </p>
                <v-autocomplete
                    v-model="picked"
                    :items="choices"
                    label="Votre groupe"
                    :prepend-inner-icon="mdiAccountGroup"
                    variant="outlined"
                    density="comfortable"
                    hide-details
                />
            </v-card-text>
            <v-card-actions class="px-4 pb-4 flex-wrap ga-2">
                <v-btn variant="text" @click="later">Plus tard</v-btn>
                <v-spacer />
                <v-btn
                    color="primary"
                    variant="flat"
                    :disabled="!picked"
                    :loading="saving"
                    @click="confirm"
                >
                    Enregistrer
                </v-btn>
            </v-card-actions>
        </v-card>
    </v-dialog>
</template>
