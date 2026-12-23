import {
    mdiAccountCog,
    mdiAccountMultiple,
    mdiCalendarEdit,
    mdiCalendarStar,
    mdiHistory,
    mdiSchool,
    mdiSitemap,
} from '@mdi/js'
import { siDiscord } from 'simple-icons'

/**
 * The admin pages, as the two menus the app bar shows in admin mode. Grouped by
 * what they touch: who someone is and which class they get, or the timetable
 * data itself.
 */
export interface AdminMenu {
    title: string
    icon: string
    items: { title: string; icon: string; to: string }[]
}

export function adminMenus(iutLabel: string): AdminMenu[] {
    return [
        {
            title: 'Comptes',
            icon: mdiAccountCog,
            items: [
                { title: 'Utilisateurs', icon: mdiAccountMultiple, to: '/admin/users' },
                {
                    title: 'Liaisons Discord',
                    icon: siDiscord.path,
                    to: '/admin/discord-mappings',
                },
                { title: `Liaisons ${iutLabel}`, icon: mdiSchool, to: '/admin/iut-mappings' },
            ],
        },
        {
            title: 'Planning',
            icon: mdiCalendarEdit,
            items: [
                { title: 'Groupes', icon: mdiSitemap, to: '/admin/groups' },
                { title: 'Événements', icon: mdiCalendarStar, to: '/admin/events' },
                { title: 'Changements', icon: mdiHistory, to: '/admin/changes' },
            ],
        },
    ]
}
