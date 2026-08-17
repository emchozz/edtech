/**
 * Domain types shared by the GraphQL server and the Nuxt UI.
 *
 * Nuxt auto-imports everything under shared/ on both sides, so this file is
 * the single definition of the contract. See DECISIONS.txt entry 4 for why
 * these are hand-written rather than generated from the SDL.
 */

export type DegreeType = 'BACHELORS' | 'MASTERS' | 'PHD' | 'CERTIFICATE'

/**
 * Doubles as the checklist grouping category. The brief asks for a checklist
 * "grouped by category" but never adds a category field, so Requirement.type
 * is treated as the category. See DECISIONS.txt entry 6.
 */
export type RequirementType =
  | 'ACADEMIC'
  | 'TESTING'
  | 'ESSAY'
  | 'RECOMMENDATION'
  | 'ADMIN'

export type EvidenceType =
  | 'DOCUMENT'
  | 'SCORE_REPORT'
  | 'TEXT'
  | 'LINK'
  | 'NONE'

export type ChecklistItemStatus = 'NOT_STARTED' | 'IN_PROGRESS' | 'COMPLETE'

export type MilestoneStatus = 'COMPLETE' | 'OVERDUE' | 'DUE_SOON' | 'UPCOMING'

export type EducationLevel =
  | 'HIGH_SCHOOL'
  | 'BACHELORS'
  | 'MASTERS'
  | 'DOCTORATE'
  | 'OTHER'

export interface Requirement {
  id: string
  type: RequirementType
  title: string
  description: string
  /** Days before the programme deadline that this item is due. */
  dueOffsetDays: number
  required: boolean
  evidenceType: EvidenceType
}

export interface Program {
  id: string
  name: string
  institution: string
  country: string
  degreeType: DegreeType
  /** ISO calendar date, YYYY-MM-DD, interpreted as UTC. */
  applicationDeadline: string
  targetTerm: string
  requirements: Requirement[]
}

export interface TestScore {
  label: string
  score: number
}

export interface StudentProfile {
  id: string
  name: string
  email: string
  educationLevel: EducationLevel
  gpa: number | null
  testScores: TestScore[]
  targetTerm: string
  createdAt: string
  updatedAt: string
}

/** What the store actually persists per requirement. Everything else is derived. */
export interface ChecklistItemState {
  status: ChecklistItemStatus
  notes: string | null
  updatedAt: string
}

/** The resolved, read-time view of a checklist item. */
export interface ChecklistItem {
  id: string
  requirementId: string
  requirement: Requirement
  status: ChecklistItemStatus
  /** Derived from the programme deadline and the requirement offset. */
  dueDate: string
  notes: string | null
  updatedAt: string | null
}

export interface Checklist {
  id: string
  profileId: string
  programId: string
  createdAt: string
  items: ChecklistItem[]
}

export interface MissingRequirement {
  requirementId: string
  title: string
  type: RequirementType
  required: boolean
  dueDate: string
  status: ChecklistItemStatus
}

export interface TimelineEvent {
  id: string
  title: string
  /** ISO calendar date, YYYY-MM-DD. */
  date: string
  status: MilestoneStatus
  relatedRequirementId: string | null
}

export interface Readiness {
  profileId: string
  programId: string
  /** 0 to 1, rounded to four decimal places. */
  readinessScore: number
  completedRequired: number
  totalRequired: number
  missingRequirements: MissingRequirement[]
  nextMilestones: TimelineEvent[]
}

export interface ProgramFilter {
  search?: string | null
  degreeType?: DegreeType | null
  country?: string | null
  deadlineBefore?: string | null
}

export interface Pagination {
  limit?: number | null
  offset?: number | null
}

export interface ProgramPage {
  items: Program[]
  total: number
  limit: number
  offset: number
  hasMore: boolean
}
