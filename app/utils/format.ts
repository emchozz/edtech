import type {
  ChecklistItemStatus,
  MilestoneStatus,
  RequirementType,
} from '#shared/types'

/** Categories in the order the checklist presents them. */
export const REQUIREMENT_TYPE_ORDER: RequirementType[] = [
  'ACADEMIC',
  'TESTING',
  'ESSAY',
  'RECOMMENDATION',
  'ADMIN',
]

export const REQUIREMENT_TYPE_LABELS: Record<RequirementType, string> = {
  ACADEMIC: 'Academic records',
  TESTING: 'Tests and assessments',
  ESSAY: 'Written submissions',
  RECOMMENDATION: 'References',
  ADMIN: 'Administration',
}

export const STATUS_LABELS: Record<ChecklistItemStatus, string> = {
  NOT_STARTED: 'Not started',
  IN_PROGRESS: 'In progress',
  COMPLETE: 'Complete',
}

export const MILESTONE_LABELS: Record<MilestoneStatus, string> = {
  COMPLETE: 'Complete',
  OVERDUE: 'Overdue',
  DUE_SOON: 'Due soon',
  UPCOMING: 'Upcoming',
}

export const MILESTONE_CLASSES: Record<MilestoneStatus, string> = {
  COMPLETE: 'bg-emerald-100 text-emerald-800 ring-emerald-200',
  OVERDUE: 'bg-rose-100 text-rose-800 ring-rose-200',
  DUE_SOON: 'bg-amber-100 text-amber-900 ring-amber-200',
  UPCOMING: 'bg-ink-100 text-ink-600 ring-ink-200',
}

export const EVIDENCE_LABELS: Record<string, string> = {
  DOCUMENT: 'Upload a document',
  SCORE_REPORT: 'Send a score report',
  TEXT: 'Write and submit',
  LINK: 'Provide a link',
  NONE: 'No evidence needed',
}

export const DEGREE_LABELS: Record<string, string> = {
  BACHELORS: "Bachelor's",
  MASTERS: "Master's",
  PHD: 'PhD',
  CERTIFICATE: 'Certificate',
}

export const EDUCATION_LEVEL_LABELS: Record<string, string> = {
  HIGH_SCHOOL: 'Secondary school',
  BACHELORS: "Bachelor's degree",
  MASTERS: "Master's degree",
  DOCTORATE: 'Doctorate',
  OTHER: 'Other',
}

/** Formats an ISO calendar date for display, keeping it in UTC. */
export function formatDate(isoDate: string): string {
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${isoDate}T00:00:00.000Z`))
}

export function formatPercent(score: number): string {
  return `${Math.round(score * 100)}%`
}
