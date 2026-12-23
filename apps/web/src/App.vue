<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useDisplay, useTheme } from 'vuetify'
import { useRoute, useRouter } from 'vue-router'
import {
    mdiAccount,
    mdiAccountClock,
    mdiAccountGroup,
    mdiAccountTie,
    mdiBookEdit,
    mdiCalendar,
    mdiDoor,
    mdiHome,
    mdiLogin,
    mdiLogout,
    mdiShieldAlert,
    mdiShieldOutline,
    mdiWeatherNight,
    mdiWeatherSunny,
} from '@mdi/js'
import { useGroupsStore } from './stores/groups.js'
import { useNotificationsStore } from './stores/notifications.js'
import { useAuthStore } from './stores/auth.js'
import { useProvidersStore } from './stores/providers.js'
import { useRemindersStore } from './stores/reminders.js'
import { useHiddenCoursesStore } from './stores/hidden-courses.js'
import { useTermsStore } from './stores/terms.js'
import { useAdminModeStore } from './stores/admin-mode.js'
import ConnectionStrip from './components/ConnectionStrip.vue'
import TermsBanner from './components/TermsBanner.vue'
import StudentGroupDialog from './components/StudentGroupDialog.vue'
import TeacherIdentityDialog from './components/TeacherIdentityDialog.vue'
import AssignmentDialogs from './components/AssignmentDialogs.vue'
import { useAssignmentsStore } from './stores/assignments.js'
import { useConnectionStore } from './stores/connection.js'
import { usePageSeo } from './lib/seo.js'
import { adminMenus } from './lib/admin-nav.js'
import { notifyAppReady } from './lib/android-app.js'
import { registerServiceWorker } from './lib/service-worker.js'

const { mobile } = useDisplay()
const theme = useTheme()
const router = useRouter()
const route = useRoute()
const groupsStore = useGroupsStore()
const providersStore = useProvidersStore()
const notifs = useNotificationsStore()
const auth = useAuthStore()
const reminders = useRemindersStore()
const hiddenCourses = useHiddenCoursesStore()
const terms = useTermsStore()
const adminMode = useAdminModeStore()
// Created here so the homework loads once for every page, and reloads as the
// account's groups settle (see stores/assignments.ts).
const assignments = useAssignmentsStore()
const connection = useConnectionStore()
const adminNav = computed(() => adminMenus(providersStore.iutLabel))

// The admin pages need admin mode (router guard). Leaving the mode while on one
// would strand the admin on a page the nav no longer offers.
watch(
    () => adminMode.active,
    (active) => {
        if (!active && route.path.startsWith('/admin')) void router.push('/')
    },
)

// The one place the head is wired up: every page's title and og: tags come from
// lib/pages.ts and follow the route, so no view carries head code of its own.
usePageSeo()

const drawerOpen = ref(false)

const isDark = ref(localStorage.getItem('study_suite_theme') === 'dark')
theme.change(isDark.value ? 'dark' : 'light')

function logout() {
    auth.logout()
    router.push('/login')
}

function logoutFromDrawer() {
    drawerOpen.value = false
    logout()
}

// The api stopped accepting the token (expired, or the account was revoked).
// The login page says so itself, so the dialog stays off there.
const expiredDialog = computed({
    get: () => auth.sessionExpired && route.path !== '/login',
    set: (open) => {
        if (!open) auth.sessionExpired = false
    },
})

function reconnect() {
    void router.push('/login')
}

function toggleTheme() {
    isDark.value = !isDark.value
    theme.change(isDark.value ? 'dark' : 'light')
    localStorage.setItem('study_suite_theme', isDark.value ? 'dark' : 'light')
}

onMounted(async () => {
    registerServiceWorker()
    // Two frames after the first navigation, the client render has replaced the
    // pre-rendered HTML on screen. Not after the awaits below: they wait on the
    // network and change nothing of the layout.
    void router
        .isReady()
        .then(() => requestAnimationFrame(() => requestAnimationFrame(notifyAppReady)))
    // Which login providers exist, and what this deployment calls them. Not
    // awaited: nothing below branches on it, and the defaults render fine.
    void providersStore.fetchProviders()
    // auth.user is restored from localStorage, so it still holds whatever was
    // true at the last login: a class an admin has since changed, a status that
    // has since been approved. Re-read it before anything branches on it.
    await auth.refresh()
    await groupsStore.onLoad()
    // CGU accepted as a visitor, before signing in: put them on the account.
    void terms.syncAccount()

    // A browser that subscribed to course reminders sends its groups to the api
    // once, at subscribe time. Re-sync them here, and on every later change: an
    // admin moving a student to another class, or the visitor picking different
    // groups, would otherwise keep being reminded of their old timetable.
    await reminders.init()
})

// A login lands here without a reload, through the callback route.
watch(
    () => auth.user?.id,
    (id) => id && void terms.syncAccount(),
)

watch(
    () => groupsStore.effectiveGroupIds,
    () => void reminders.syncGroups(),
    { deep: true },
)
// Opened offline with no copy of the groups: their hierarchy is still missing.
watch(
    () => connection.retries,
    () => {
        if (groupsStore.allGroups.length === 0) void groupsStore.onLoad().catch(() => {})
    },
)
// Hiding a course has to reach the api too, or the reminder still fires.
watch(
    () => hiddenCourses.key,
    () => void reminders.syncGroups(),
)

const commitHash = import.meta.env.VITE_GIT_COMMIT_HASH
const shortHash = commitHash?.slice(0, 7) ?? 'unknown'

// Every page stays listed: the router sends a visitor to /login when a page
// needs an account, which explains the app better than hiding it would.
const navItems = [
    { title: 'Accueil', icon: mdiHome, to: '/' },
    { title: 'Planning', icon: mdiCalendar, to: '/planning' },
    { title: 'Groupes', icon: mdiAccountGroup, to: '/groups' },
    { title: 'Devoirs', icon: mdiBookEdit, to: '/homework' },
    { title: 'Enseignants', icon: mdiAccountTie, to: '/teachers' },
    { title: 'Salles', icon: mdiDoor, to: '/rooms' },
    { title: 'Profil', icon: mdiAccount, to: '/profile' },
]
</script>

<template>
    <v-app>
        <v-navigation-drawer v-if="mobile" v-model="drawerOpen" temporary>
            <v-list nav>
                <v-list-item
                    v-for="item in navItems"
                    :key="item.to"
                    :prepend-icon="item.icon"
                    :title="item.title"
                    :to="item.to"
                    @click="drawerOpen = false"
                />
                <template v-if="adminMode.active">
                    <template v-for="menu in adminNav" :key="menu.title">
                        <v-list-subheader>{{ menu.title }}</v-list-subheader>
                        <v-list-item
                            v-for="item in menu.items"
                            :key="item.to"
                            :prepend-icon="item.icon"
                            :title="item.title"
                            :to="item.to"
                            @click="drawerOpen = false"
                        />
                    </template>
                </template>
            </v-list>
            <template #append>
                <v-divider />
                <v-list nav density="compact">
                    <v-list-item
                        v-if="auth.isAdmin"
                        :prepend-icon="adminMode.active ? mdiShieldAlert : mdiShieldOutline"
                        :title="adminMode.active ? 'Quitter le mode admin' : 'Mode admin'"
                        :base-color="adminMode.active ? 'error' : undefined"
                        @click="adminMode.toggle()"
                    />
                    <v-list-item
                        v-if="auth.isAuthenticated"
                        :prepend-icon="mdiLogout"
                        title="Se déconnecter"
                        :subtitle="auth.user?.displayName"
                        @click="logoutFromDrawer"
                    />
                    <v-list-item
                        v-else
                        :prepend-icon="mdiLogin"
                        title="Se connecter"
                        to="/login"
                        @click="drawerOpen = false"
                    />
                </v-list>
            </template>
        </v-navigation-drawer>

        <v-app-bar
            :color="adminMode.active ? 'error' : 'primary'"
            :title="adminMode.active ? 'Study Suite · admin' : 'Study Suite'"
        >
            <template #prepend v-if="mobile">
                <v-app-bar-nav-icon @click="drawerOpen = !drawerOpen" />
            </template>

            <template v-if="!mobile" #append>
                <v-btn v-for="item in navItems" :key="item.to" :to="item.to" icon>
                    <v-icon>{{ item.icon }}</v-icon>
                    <v-tooltip activator="parent" location="bottom">{{ item.title }}</v-tooltip>
                </v-btn>
                <template v-if="adminMode.active">
                    <v-divider vertical class="mx-2" />
                    <v-menu v-for="menu in adminNav" :key="menu.title" location="bottom end">
                        <template #activator="{ props: menuProps }">
                            <v-btn icon v-bind="menuProps">
                                <v-icon>{{ menu.icon }}</v-icon>
                                <v-tooltip activator="parent" location="bottom">{{
                                    menu.title
                                }}</v-tooltip>
                            </v-btn>
                        </template>
                        <v-list density="compact" nav>
                            <v-list-subheader>{{ menu.title }}</v-list-subheader>
                            <v-list-item
                                v-for="item in menu.items"
                                :key="item.to"
                                :prepend-icon="item.icon"
                                :title="item.title"
                                :to="item.to"
                            />
                        </v-list>
                    </v-menu>
                </template>
                <v-divider vertical class="mx-2" />
                <v-btn v-if="auth.isAdmin" icon @click="adminMode.toggle()">
                    <v-icon>{{ adminMode.active ? mdiShieldAlert : mdiShieldOutline }}</v-icon>
                    <v-tooltip activator="parent" location="bottom">{{
                        adminMode.active ? 'Quitter le mode admin' : 'Mode admin'
                    }}</v-tooltip>
                </v-btn>
                <v-btn v-if="auth.isAuthenticated" icon @click="logout">
                    <v-icon>{{ mdiLogout }}</v-icon>
                    <v-tooltip activator="parent" location="bottom">Se déconnecter</v-tooltip>
                </v-btn>
                <v-btn v-else icon to="/login">
                    <v-icon>{{ mdiLogin }}</v-icon>
                    <v-tooltip activator="parent" location="bottom">Se connecter</v-tooltip>
                </v-btn>
                <v-btn icon @click="toggleTheme">
                    <v-icon>{{ isDark ? mdiWeatherSunny : mdiWeatherNight }}</v-icon>
                    <v-tooltip activator="parent" location="bottom">{{
                        isDark ? 'Mode clair' : 'Mode sombre'
                    }}</v-tooltip>
                </v-btn>
            </template>

            <template v-else #append>
                <v-btn :icon="isDark ? mdiWeatherSunny : mdiWeatherNight" @click="toggleTheme" />
            </template>
        </v-app-bar>

        <v-main>
            <ConnectionStrip />
            <router-view />
        </v-main>

        <v-footer class="d-flex flex-column text-center">
            <div class="mb-1">
                Fait avec ❤️ par
                <a
                    href="https://bloomyindev.me"
                    class="text-primary text-decoration-none font-weight-bold"
                    >Bloomy</a
                >
            </div>
            <nav class="text-caption d-flex flex-wrap justify-center ga-3 mb-1">
                <router-link to="/legal" class="text-medium-emphasis">Mentions légales</router-link>
                <router-link to="/privacy" class="text-medium-emphasis"
                    >Confidentialité</router-link
                >
                <router-link to="/terms" class="text-medium-emphasis">CGU</router-link>
            </nav>
            <div class="text-caption text-medium-emphasis">
                Commit Hash:
                <a
                    :href="`https://github.com/BloomyInDev/study_suite/commit/${commitHash}`"
                    class="text-medium-emphasis text-decoration-underline commit-hash"
                    target="_blank"
                    >{{ shortHash }}</a
                >
            </div>
        </v-footer>

        <TermsBanner />
        <v-dialog v-model="expiredDialog" max-width="400">
            <v-card title="Session expirée" :prepend-icon="mdiAccountClock">
                <v-card-text>
                    Votre connexion a expiré. Reconnectez-vous pour retrouver vos devoirs et votre
                    profil.
                </v-card-text>
                <v-card-actions>
                    <v-spacer />
                    <v-btn variant="text" @click="expiredDialog = false">Plus tard</v-btn>
                    <v-btn color="primary" variant="flat" @click="reconnect">
                        Se reconnecter
                    </v-btn>
                </v-card-actions>
            </v-card>
        </v-dialog>
        <TeacherIdentityDialog />
        <StudentGroupDialog />
        <AssignmentDialogs v-if="assignments.available" />

        <template v-for="notif in notifs.notifications" :key="notif.id">
            <v-snackbar
                :model-value="true"
                :color="notif.color"
                :timeout="notif.timeout"
                location="bottom right"
                @update:model-value="
                    notifs.notifications.splice(notifs.notifications.indexOf(notif), 1)
                "
            >
                {{ notif.text }}
            </v-snackbar>
        </template>
    </v-app>
</template>

<style scoped>
.commit-hash::after {
    content: ' ↗';
    font-size: 0.75em;
}
</style>
