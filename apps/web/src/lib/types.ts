export interface Teacher {
    id: string
    firstName: string
    lastName: string
    available?: boolean
}

export interface Room {
    id: string
    name: string
}

export interface Group {
    id: string
    internalName: string
    displayName?: string | null
    hidden?: boolean
    parents?: GroupRef[]
    children?: GroupRef[]
}

export interface GroupRef {
    id: string
    internalName: string
    displayName?: string | null
}

export interface ApiEvent {
    id: string
    title: string
    startDate: string | number
    endDate: string | number
    source: string
    /** `#rrggbb` the planning paints the event with; null when it paints none. */
    color: string | null
    rooms: Room[]
    teachers: Teacher[]
    groups: Group[]
}

export interface Event extends Omit<ApiEvent, 'startDate' | 'endDate'> {
    start: Date
    end: Date
}

export interface WeekAnswer {
    events: Event[]
    /**
     * When the server sent it, in epoch ms by its own clock. The service worker
     * falls back on an old answer when the network fails, and this tells. Null
     * when the api answered with an error, `events` being empty then.
     */
    answeredAt: number | null
    /** Whether the server could not be reached, and this is a copy of an earlier answer. */
    stale: boolean
}

export interface TeacherWithDetails extends Teacher {
    available: boolean
    currentEvent: Event | null
}

export interface RoomWithDetails extends Room {
    available: boolean
    todayEvents: Event[]
}

export function enhanceEvent(e: ApiEvent): Event {
    return { ...e, start: new Date(e.startDate), end: new Date(e.endDate) }
}

export interface Assignment {
    id: string
    title: string
    subject: string | null
    description: string | null
    dueDate: string
    studentGroup: { id: string; internalName: string; displayName?: string | null }
    event: { id: string; title: string } | null
    /** The course it was due at, once that course has left the planning. */
    removedCourseTitle: string | null
    /** `isTeacher`: only teachers, or an admin with admin mode on, may change it. */
    createdBy: { id: string; displayName: string; isTeacher: boolean } | null
    updatedBy: { id: string; displayName: string } | null
    completedByMe: boolean
    completionCount: number
    createdAt: string
    updatedAt: string
}

export enum Duration {
    DAY = 'day',
    WEEK = 'week',
}

export type ChangeType = 'added' | 'removed' | 'updated' | 'moved'

export interface ChangeRelations {
    rooms: string[]
    teachers: { firstName: string; lastName: string }[]
    groups: string[]
}

export interface ApiEventChange {
    id: string
    changeType: ChangeType
    title: string
    startDate: string | number
    endDate: string | number
    newStartDate: string | number | null
    newEndDate: string | number | null
    groups: string[]
    diff: { before: ChangeRelations; after: ChangeRelations } | null
    detectedAt: string
}

export interface EventChange extends Omit<
    ApiEventChange,
    'startDate' | 'endDate' | 'newStartDate' | 'newEndDate'
> {
    start: Date
    end: Date
    newStart: Date | null
    newEnd: Date | null
}

export function enhanceChange(c: ApiEventChange): EventChange {
    return {
        ...c,
        start: new Date(c.startDate),
        end: new Date(c.endDate),
        newStart: c.newStartDate === null ? null : new Date(c.newStartDate),
        newEnd: c.newEndDate === null ? null : new Date(c.newEndDate),
    }
}
