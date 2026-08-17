/**
 * The readiness domain. Pure functions only: no store access, no HTTP, no clock.
 *
 * `now` is passed in rather than read, so every result is deterministic and the
 * tests do not depend on the day they run. This is also the layer the whole
 * exercise is really about, which is why it is isolated and covered first.
 *
 * Nothing derived is ever persisted. Due dates, the readiness score, the missing
 * list, and the timeline are all recomputed from
 *   (programme definition + stored per-requirement status)
 * on every read. Nothing derived is written down, so the score, the missing
 * list, and the checklist have no second copy that could go stale.
 */

import type {
  ChecklistItem,
  ChecklistItemState,
  MilestoneStatus,
  MissingRequirement,
  Program,
  TimelineEvent,
} from '#shared/types'
import { computeDueDate, daysUntil } from '#shared/dates'

/** A milestone this many days away or fewer is flagged as due soon. */
export const DUE_SOON_WINDOW_DAYS = 14

/** How many upcoming milestones the dashboard asks for by default. */
export const DEFAULT_MILESTONE_LIMIT = 5

export interface ReadinessSummary {
  readinessScore: number
  completedRequired: number
  totalRequired: number
  missingRequirements: MissingRequirement[]
}

function roundToFour(value: number): number {
  return Math.round(value * 10_000) / 10_000
}

/**
 * Resolves the stored state for a programme into full checklist items.
 *
 * Stored state is keyed by requirement id and holds only status, notes, and a
 * timestamp. Requirements with no stored state come back as NOT_STARTED, which
 * is what makes "no checklist item" and "not complete" the same case downstream.
 */
export function buildChecklistItems(
  program: Program,
  states: Record<string, ChecklistItemState>,
): ChecklistItem[] {
  return program.requirements.map((requirement) => {
    const stored = states[requirement.id]

    return {
      id: `${program.id}:${requirement.id}`,
      requirementId: requirement.id,
      requirement,
      status: stored?.status ?? 'NOT_STARTED',
      dueDate: computeDueDate(
        program.applicationDeadline,
        requirement.dueOffsetDays,
      ),
      notes: stored?.notes ?? null,
      updatedAt: stored?.updatedAt ?? null,
    }
  })
}

function compareMissing(a: MissingRequirement, b: MissingRequirement): number {
  if (a.required !== b.required) return a.required ? -1 : 1
  if (a.dueDate !== b.dueDate) return a.dueDate < b.dueDate ? -1 : 1

  return a.title.localeCompare(b.title)
}

/**
 * Readiness score and the missing list.
 *
 * The score counts required requirements only, as the brief specifies. The
 * missing list includes optional requirements as well, each carrying its
 * `required` flag, so the UI can lead with the blocking ones without a second
 * query. Required items sort first, then by due date.
 */
export function computeReadiness(
  program: Program,
  items: ChecklistItem[],
): ReadinessSummary {
  const requiredItems = items.filter((item) => item.requirement.required)
  const totalRequired = requiredItems.length
  const completedRequired = requiredItems.filter(
    (item) => item.status === 'COMPLETE',
  ).length

  // A programme with no required requirements has nothing outstanding, so it
  // reads as fully ready rather than as a division by zero.
  const readinessScore =
    totalRequired === 0 ? 1 : roundToFour(completedRequired / totalRequired)

  const missingRequirements = items
    .filter((item) => item.status !== 'COMPLETE')
    .map<MissingRequirement>((item) => ({
      requirementId: item.requirementId,
      title: item.requirement.title,
      type: item.requirement.type,
      required: item.requirement.required,
      dueDate: item.dueDate,
      status: item.status,
    }))
    .sort(compareMissing)

  return {
    readinessScore,
    completedRequired,
    totalRequired,
    missingRequirements,
  }
}

function milestoneStatus(
  isComplete: boolean,
  date: string,
  now: string,
): MilestoneStatus {
  if (isComplete) return 'COMPLETE'

  const days = daysUntil(now, date)

  if (days < 0) return 'OVERDUE'
  if (days <= DUE_SOON_WINDOW_DAYS) return 'DUE_SOON'

  return 'UPCOMING'
}

function compareEvents(a: TimelineEvent, b: TimelineEvent): number {
  if (a.date !== b.date) return a.date < b.date ? -1 : 1

  // Stable tie-break, so two items sharing a due date never swap between reads.
  return a.title.localeCompare(b.title)
}

/**
 * One event per requirement, plus the application deadline itself.
 *
 * The deadline is included because it is the milestone the student actually
 * cares about, and it is the only date in the timeline that is not derived
 * from an offset.
 */
export function buildTimeline(
  program: Program,
  items: ChecklistItem[],
  now: string,
): TimelineEvent[] {
  const events = items.map<TimelineEvent>((item) => ({
    id: `evt-${item.requirementId}`,
    title: item.requirement.title,
    date: item.dueDate,
    status: milestoneStatus(item.status === 'COMPLETE', item.dueDate, now),
    relatedRequirementId: item.requirementId,
  }))

  const allRequiredComplete = items
    .filter((item) => item.requirement.required)
    .every((item) => item.status === 'COMPLETE')

  events.push({
    id: `evt-${program.id}-deadline`,
    title: `${program.name} application deadline`,
    date: program.applicationDeadline,
    status: milestoneStatus(
      allRequiredComplete,
      program.applicationDeadline,
      now,
    ),
    relatedRequirementId: null,
  })

  return events.sort(compareEvents)
}

/**
 * The next milestones for the dashboard.
 *
 * Overdue events are kept rather than filtered out: they are still outstanding,
 * and hiding them is exactly the failure the dashboard exists to prevent.
 */
export function selectNextMilestones(
  events: TimelineEvent[],
  limit: number = DEFAULT_MILESTONE_LIMIT,
): TimelineEvent[] {
  return events
    .filter((event) => event.status !== 'COMPLETE')
    .slice(0, limit)
}
