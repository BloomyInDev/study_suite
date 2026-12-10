import { sql } from 'drizzle-orm'
import { assignments } from '../schema/index.js'

/**
 * An `assignments.due_date` value shifted by as much as its course moved, for
 * an `UPDATE ... SET`. Homework set "at a course" stays at the course, and one
 * due some time before or after it keeps that gap.
 */
export function shiftedDueDate(oldStart: Date, newStart: Date) {
    const ms = newStart.getTime() - oldStart.getTime()
    return sql`${assignments.dueDate} + ${ms} * interval '1 millisecond'`
}
