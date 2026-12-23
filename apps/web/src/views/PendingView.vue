<script setup lang="ts">
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { mdiAccountCancelOutline, mdiClockOutline, mdiLogout, mdiRefresh } from '@mdi/js'
import { useAuthStore } from '../stores/auth.js'

const auth = useAuthStore()
const router = useRouter()
const refreshing = ref(false)

async function checkApproval() {
    refreshing.value = true
    try {
        await auth.refresh()
        if (auth.isApproved) router.push('/')
    } finally {
        refreshing.value = false
    }
}

function logout() {
    auth.logout()
    router.push('/login')
}
</script>

<template>
    <v-container class="d-flex align-center justify-center" style="min-height: 80vh">
        <v-card max-width="480" width="100%" elevation="4">
            <v-card-text class="text-center pa-8">
                <v-icon v-if="auth.isRejected" size="64" color="error" class="mb-4"
                    >{{ mdiAccountCancelOutline }}</v-icon
                >
                <v-icon v-else size="64" color="warning" class="mb-4">{{ mdiClockOutline }}</v-icon>
                <div class="text-h6 font-weight-bold mb-2">
                    {{ auth.isRejected ? 'Accès refusé' : 'Compte en attente' }}
                </div>
                <div class="text-medium-emphasis mb-6">
                    <template v-if="auth.isRejected">
                        L'accès à cette application vous a été refusé par un administrateur.
                        Contactez-le si vous pensez qu'il s'agit d'une erreur.
                    </template>
                    <template v-else>
                        Votre compte est en attente de validation par un administrateur. Vous serez
                        notifié dès que votre accès sera approuvé.
                    </template>
                </div>
                <div class="text-caption text-medium-emphasis mb-6">
                    Connecté en tant que
                    <strong>{{ auth.user?.displayName }}</strong>
                </div>
                <div class="d-flex flex-column gap-2">
                    <v-btn
                        color="primary"
                        :prepend-icon="mdiRefresh"
                        :loading="refreshing"
                        @click="checkApproval"
                    >
                        Vérifier mon statut
                    </v-btn>
                    <v-btn
                        variant="text"
                        color="error"
                        :prepend-icon="mdiLogout"
                        @click="logout"
                    >
                        Se déconnecter
                    </v-btn>
                </div>
            </v-card-text>
        </v-card>
    </v-container>
</template>
