<script setup lang="ts">
import { useAssignmentsStore } from '../stores/assignments.js'
import AssignmentDetailDialog from './AssignmentDetailDialog.vue'
import AssignmentFormDialog from './AssignmentFormDialog.vue'

// The homework dialogs, mounted once in App.vue. Pages open them through the
// store (`openDetail`, `openCreate`, `openEdit`) rather than each carrying a copy.
const store = useAssignmentsStore()
</script>

<template>
    <AssignmentDetailDialog
        v-model="store.detailOpen"
        :assignment="store.viewing"
        @edit="store.viewing && store.openEdit(store.viewing)"
        @toggle="store.viewing && store.toggleDone(store.viewing, $event)"
    />
    <AssignmentFormDialog
        v-model="store.formOpen"
        :editing="store.editing"
        :from-event="store.fromEvent"
        @saved="store.upsert"
        @deleted="store.remove"
    />
</template>
