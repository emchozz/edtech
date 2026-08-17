/**
 * Date helpers for the readiness domain.
 *
 * Every date in this application is an ISO calendar date (YYYY-MM-DD) that is
 * interpreted as UTC midnight. Local time is never used, because a reviewer in
 * a different timezone to the author would otherwise see due dates shift by a
 * day. See DECISIONS.txt entry 5.
 *
 * This lives in shared/ rather than server/domain/ because the programme detail
 * page previews due dates before any checklist exists. Duplicating the offset
 * arithmetic in a Vue template is exactly how the client and the server drift
 * apart, so both sides call this one implementation.
 */

const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/
const MS_PER_DAY = 86_400_000

/** Formats a Date as a UTC calendar date. */
export function toIsoDate(date: Date): string {
  return date.toISOString().slice(0, 10)
}

/** Parses an ISO calendar date to epoch milliseconds at UTC midnight. */
export function parseIsoDate(value: string, label = 'date'): number {
  if (!ISO_DATE_PATTERN.test(value)) {
    throw new Error(
      `${label} must be an ISO calendar date in YYYY-MM-DD form, received "${value}"`,
    )
  }

  const ms = Date.parse(`${value}T00:00:00.000Z`)

  if (Number.isNaN(ms)) {
    throw new Error(`${label} is not a real calendar date, received "${value}"`)
  }

  return ms
}

/**
 * The due date for a requirement.
 *
 * Note the direction: the brief defines this as deadline MINUS the offset, so a
 * larger offset means an earlier due date. Reading it as an offset forward from
 * the deadline is the obvious mistake, and it produces due dates that fall after
 * the deadline itself.
 */
export function computeDueDate(
  applicationDeadline: string,
  dueOffsetDays: number,
): string {
  if (!Number.isInteger(dueOffsetDays)) {
    throw new Error(
      `dueOffsetDays must be a whole integer number of days, received ${dueOffsetDays}`,
    )
  }

  const deadline = parseIsoDate(applicationDeadline, 'applicationDeadline')

  return toIsoDate(new Date(deadline - dueOffsetDays * MS_PER_DAY))
}

/** Whole days from one calendar date to another. Negative when `to` is in the past. */
export function daysUntil(from: string, to: string): number {
  const start = parseIsoDate(from, 'from')
  const end = parseIsoDate(to, 'to')

  return Math.round((end - start) / MS_PER_DAY)
}

/** Today as a UTC calendar date. The only place the domain reads the clock. */
export function today(clock: () => Date = () => new Date()): string {
  return toIsoDate(clock())
}
