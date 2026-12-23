<script setup lang="ts">
import { mdiCalendar, mdiCheckCircleOutline } from '@mdi/js'
</script>

<template>
    <v-card class="text-center pa-6">
        <v-icon size="64" color="success" class="mb-4">{{ mdiCheckCircleOutline }}</v-icon>
        <h2 class="text-h5 mb-2">Aucun cours cette semaine</h2>
        <p class="text-body-1 text-medium-emphasis mb-4">Profitez de votre temps libre !</p>
        <v-btn color="primary" variant="outlined" to="/planning" :prepend-icon="mdiCalendar">
            Voir l'emploi du temps
        </v-btn>
    </v-card>
</template>
