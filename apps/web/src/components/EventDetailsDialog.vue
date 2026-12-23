<script setup lang="ts">
import { computed, inject, ref } from 'vue'
import { groupLabel } from '../lib/group-label.js'
import type { Event } from '../lib/types.js'
import { formatFullDate } from '../lib/date.js'
import { MAX_HIDDEN_COURSES } from '@studysuite/shared/hidden-courses'
import { mdiEyeOff, mdiPlus } from '@mdi/js'
import { CAN_HIDE_COURSES, useHiddenCoursesStore } from '../stores/hidden-courses.js'
import { useNotificationsStore } from '../stores/notifications.js'
import { useAssignmentsStore } from '../stores/assignments.js'
import { useAuthStore } from '../stores/auth.js'
import AssignmentCard from './AssignmentCard.vue'

const props = defineProps<{ event: Event }>()
/** Optional: a parent can open the dialog itself, as CalendarEvent does for `?event=`. */
const open = defineModel<boolean>('open', { default: false })

const canHide = inject(CAN_HIDE_COURSES, ref(false))
const hiddenCourses = useHiddenCoursesStore()
const notifs = useNotificationsStore()
const auth = useAuthStore()
const assignments = useAssignmentsStore()

/** Same gate as the homework page's "Nouveau": an approved account with homework to read. */
const canAddHomework = computed(() => assignments.available && (auth.isApproved || auth.isAdmin))
/** The account's homework due at this course. */
const homework = computed(() => assignments.forEvent(props.event.id))

function hideCourse(close: () => void) {
    if (!hiddenCourses.hide(props.event.title)) {
        notifs.warning(
            `Vous masquez déjà ${MAX_HIDDEN_COURSES} cours, le maximum. Réaffichez-en un depuis votre profil.`,
            5000,
        )
        return
    }
    notifs.info(
        `«\u00a0${props.event.title}\u00a0» est masqué. Vous pouvez le réafficher depuis votre profil.`,
        5000,
    )
    close()
}

const groupAccentClass = (index: number): string => {
    const accents = [
        'group-badge--blue',
        'group-badge--teal',
        'group-badge--amber',
        'group-badge--rose',
    ]
    return accents[index % accents.length]!
}
</script>

<template>
    <v-dialog v-model="open" max-width="500">
        <template #activator="{ props }">
            <slot name="activator" :props="props" />
        </template>
        <template #default="{ isActive }">
            <v-card :title="event.title">
                <v-card-text>
                    <div class="mb-2"><strong>Titre :</strong> {{ event.title }}</div>
                    <div class="mb-2">
                        <strong>Groupes :</strong>
                        <div v-if="event.groups.length > 0" class="group-list mt-1">
                            <span
                                v-for="(group, index) in event.groups"
                                :key="group.id"
                                :class="['group-badge', groupAccentClass(index)]"
                                >{{ groupLabel(group) }}</span
                            >
                        </div>
                        <span v-else>Aucun groupe</span>
                    </div>
                    <div class="mb-2">
                        <strong>Date et heure :</strong><br />
                        {{ formatFullDate(event.start) }}<br />
                        {{ formatFullDate(event.end) }}
                    </div>
                    <div class="mb-2">
                        <strong>Enseignants :</strong>
                        {{
                            event.teachers.map((t) => `${t.firstName} ${t.lastName}`).join(', ') ||
                            'N/A'
                        }}
                    </div>
                    <div v-if="event.rooms.length > 0">
                        <strong>Salle :</strong> {{ event.rooms.map((r) => r.name).join(', ') }}
                    </div>
                    <template v-if="canAddHomework || homework.length > 0">
                        <v-divider class="my-3" />
                        <div class="d-flex align-center">
                            <strong>Devoirs</strong>
                            <v-spacer />
                            <v-btn
                                v-if="canAddHomework"
                                color="primary"
                                variant="tonal"
                                size="small"
                                :prepend-icon="mdiPlus"
                                text="Ajouter un devoir"
                                @click="assignments.openCreate(event)"
                            />
                        </div>
                        <v-list v-if="homework.length > 0" density="compact" class="mt-1 pa-0">
                            <AssignmentCard
                                v-for="a in homework"
                                :key="a.id"
                                :assignment="a"
                                compact
                                @click="assignments.openDetail(a)"
                                @toggle="assignments.toggleDone(a, $event)"
                            />
                        </v-list>
                        <div v-else class="text-caption text-medium-emphasis mt-1">
                            Aucun devoir pour ce cours.
                        </div>
                    </template>
                </v-card-text>
                <v-card-actions>
                    <v-btn
                        v-if="canHide"
                        :prepend-icon="mdiEyeOff"
                        text="Masquer ce cours"
                        @click="hideCourse(() => (isActive.value = false))"
                    />
                    <v-spacer />
                    <v-btn text="Fermer" @click="isActive.value = false" />
                </v-card-actions>
            </v-card>
        </template>
    </v-dialog>
</template>

<style scoped>
.group-list {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
}
.group-badge {
    display: inline-flex;
    align-items: center;
    padding: 3px 10px;
    border-radius: 999px;
    border: 1px solid transparent;
    font-size: 0.8rem;
    font-weight: 600;
    line-height: 1.2;
}
.group-badge--blue {
    color: #0c4a6e;
    background: #e0f2fe;
    border-color: #7dd3fc;
}
.group-badge--teal {
    color: #115e59;
    background: #ccfbf1;
    border-color: #5eead4;
}
.group-badge--amber {
    color: #92400e;
    background: #fef3c7;
    border-color: #fcd34d;
}
.group-badge--rose {
    color: #9f1239;
    background: #ffe4e6;
    border-color: #fda4af;
}
</style>
