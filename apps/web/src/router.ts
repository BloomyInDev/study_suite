import type { RouteRecordRaw, Router } from 'vue-router'
import { useAuthStore } from './stores/auth.js'
import { useAdminModeStore } from './stores/admin-mode.js'

// vite-ssg owns the router instance, since it needs a memory history to render
// each route at build time. This module only describes the routes and the guard.
export const routes: RouteRecordRaw[] = [
    { path: '/login', component: () => import('./views/LoginView.vue') },
    { path: '/pending', component: () => import('./views/PendingView.vue') },
    { path: '/auth/callback', component: () => import('./views/AuthCallbackView.vue') },
    { path: '/', component: () => import('./views/HomeView.vue') },
    { path: '/planning', component: () => import('./views/PlanningView.vue') },
    {
        path: '/planning/changes',
        component: () => import('./views/PlanningChangesView.vue'),
    },
    // Comparing is the planning's own group picker now; old links land there.
    { path: '/planning/compare', redirect: '/planning' },
    {
        path: '/teachers',
        component: () => import('./views/TeachersView.vue'),
        meta: { requiresAuth: true },
    },
    {
        path: '/rooms',
        component: () => import('./views/RoomsView.vue'),
        meta: { requiresAuth: true },
    },
    {
        path: '/groups',
        component: () => import('./views/GroupsNowView.vue'),
        meta: { requiresAuth: true },
    },
    {
        path: '/homework',
        component: () => import('./views/AssignmentsView.vue'),
        meta: { requiresAuth: true },
    },
    // No auth: a visitor's group selection lives here too, and the view
    // already picks the right card for account holders and visitors alike.
    { path: '/profile', component: () => import('./views/ProfileView.vue') },
    { path: '/legal', component: () => import('./views/LegalNoticeView.vue') },
    { path: '/privacy', component: () => import('./views/PrivacyView.vue') },
    { path: '/terms', component: () => import('./views/TermsView.vue') },
    {
        path: '/admin',
        redirect: '/admin/groups',
        meta: { requiresAuth: true, requiresAdmin: true },
        children: [
            { path: 'groups', component: () => import('./views/GroupAdminView.vue') },
            { path: 'users', component: () => import('./views/admin/UsersAdminView.vue') },
            { path: 'changes', component: () => import('./views/admin/ChangesAdminView.vue') },
            {
                path: 'discord-mappings',
                component: () => import('./views/admin/DiscordMappingsAdminView.vue'),
            },
            {
                path: 'iut-mappings',
                component: () => import('./views/admin/IutMappingsAdminView.vue'),
            },
            { path: 'events', component: () => import('./views/admin/EventsAdminView.vue') },
        ],
    },
]

const LEGAL_PATHS = ['/legal', '/privacy', '/terms']

export function registerGuards(router: Router) {
    router.beforeEach((to) => {
        const auth = useAuthStore()

        if (to.path === '/login') {
            if (auth.isAuthenticated && auth.isApproved) return '/'
            return true
        }

        if (to.path === '/pending' || to.path === '/auth/callback') return true

        // A pending or rejected account still gets to read what it agreed to.
        if (LEGAL_PATHS.includes(to.path)) return true

        if (to.meta.requiresAuth && !auth.isAuthenticated) return '/login'

        if (
            auth.isAuthenticated &&
            (auth.isPending || auth.isRejected) &&
            !auth.isAdmin &&
            to.path !== '/pending'
        )
            return '/pending'

        // Admin pages need admin mode on, not just the flag: an admin account is
        // often a student's, and browses as one until the mode is switched on.
        if (to.meta.requiresAdmin && !useAdminModeStore().active) return '/'

        return true
    })
}
