/**
 * The GraphQL contract.
 *
 * Two deliberate departures from the brief's suggested signatures, both made
 * because the brief's version is ambiguous rather than because it is
 * inconvenient. Both are listed in the README's assumptions section, since an
 * undocumented deviation from a spec is indistinguishable from a mistake.
 *
 *  1. updateChecklistItem takes programId as well as profileId. A requirement id
 *     is only unique within a programme, and a profile may track several
 *     programmes, so profileId plus requirementId does not identify one row.
 *
 *  2. createChecklist and updateChecklistItem return a payload carrying the
 *     checklist, the readiness, and the timeline together. The dashboard needs
 *     all three after any change, and returning them from the mutation keeps the
 *     UI to a single round trip and removes any window where the score on screen
 *     disagrees with the checklist next to it.
 */

export const typeDefs = /* GraphQL */ `
  """
  An ISO 8601 calendar date, YYYY-MM-DD, always interpreted as UTC.
  """
  scalar Date

  enum DegreeType {
    BACHELORS
    MASTERS
    PHD
    CERTIFICATE
  }

  """
  Doubles as the checklist grouping category.
  """
  enum RequirementType {
    ACADEMIC
    TESTING
    ESSAY
    RECOMMENDATION
    ADMIN
  }

  """
  What the student has to supply. Recorded for display only; this build does not
  handle uploads.
  """
  enum EvidenceType {
    DOCUMENT
    SCORE_REPORT
    TEXT
    LINK
    NONE
  }

  enum ChecklistItemStatus {
    NOT_STARTED
    IN_PROGRESS
    COMPLETE
  }

  enum MilestoneStatus {
    COMPLETE
    OVERDUE
    DUE_SOON
    UPCOMING
  }

  enum EducationLevel {
    HIGH_SCHOOL
    BACHELORS
    MASTERS
    DOCTORATE
    OTHER
  }

  type Requirement {
    id: ID!
    type: RequirementType!
    title: String!
    description: String!
    """
    Days before the application deadline that this item is due.
    """
    dueOffsetDays: Int!
    required: Boolean!
    evidenceType: EvidenceType!
  }

  type Program {
    id: ID!
    name: String!
    institution: String!
    country: String!
    degreeType: DegreeType!
    applicationDeadline: Date!
    targetTerm: String!
    requirements: [Requirement!]!
  }

  type ProgramPage {
    items: [Program!]!
    total: Int!
    limit: Int!
    offset: Int!
    hasMore: Boolean!
  }

  type TestScore {
    label: String!
    score: Float!
  }

  type StudentProfile {
    id: ID!
    name: String!
    email: String!
    educationLevel: EducationLevel!
    gpa: Float
    testScores: [TestScore!]!
    targetTerm: String!
    createdAt: String!
    updatedAt: String!
  }

  type ChecklistItem {
    id: ID!
    requirementId: ID!
    requirement: Requirement!
    status: ChecklistItemStatus!
    """
    Derived from the programme deadline and the requirement offset. Never stored.
    """
    dueDate: Date!
    notes: String
    updatedAt: String
  }

  type Checklist {
    id: ID!
    profileId: ID!
    programId: ID!
    """
    Null until the student first interacts with this programme.
    """
    createdAt: String
    items: [ChecklistItem!]!
  }

  type MissingRequirement {
    requirementId: ID!
    title: String!
    type: RequirementType!
    required: Boolean!
    dueDate: Date!
    status: ChecklistItemStatus!
  }

  type TimelineEvent {
    id: ID!
    title: String!
    date: Date!
    status: MilestoneStatus!
    """
    Null for the application deadline, which is not tied to one requirement.
    """
    relatedRequirementId: ID
  }

  type Readiness {
    profileId: ID!
    programId: ID!
    """
    Completed required requirements divided by total required, 0 to 1.
    """
    readinessScore: Float!
    completedRequired: Int!
    totalRequired: Int!
    missingRequirements: [MissingRequirement!]!
    """
    Outstanding milestones in date order. Overdue items are included.
    """
    nextMilestones: [TimelineEvent!]!
  }

  type ChecklistPayload {
    checklist: Checklist!
    readiness: Readiness!
    timeline: [TimelineEvent!]!
  }

  input ProgramFilter {
    search: String
    degreeType: DegreeType
    country: String
    deadlineBefore: Date
  }

  input PaginationInput {
    limit: Int
    offset: Int
  }

  input TestScoreInput {
    label: String!
    score: Float!
  }

  input CreateProfileInput {
    name: String!
    email: String!
    educationLevel: EducationLevel!
    gpa: Float
    testScores: [TestScoreInput!]
    targetTerm: String!
  }

  input UpdateProfileInput {
    name: String
    email: String
    educationLevel: EducationLevel
    gpa: Float
    testScores: [TestScoreInput!]
    targetTerm: String
  }

  input UpdateChecklistItemInput {
    profileId: ID!
    programId: ID!
    requirementId: ID!
    status: ChecklistItemStatus
    notes: String
  }

  type Query {
    programs(filter: ProgramFilter, pagination: PaginationInput): ProgramPage!
    program(id: ID!): Program
    profile(id: ID!): StudentProfile
    checklist(profileId: ID!, programId: ID!): Checklist!
    readiness(profileId: ID!, programId: ID!): Readiness!
    timeline(profileId: ID!, programId: ID!): [TimelineEvent!]!
  }

  type Mutation {
    createProfile(input: CreateProfileInput!): StudentProfile!
    updateProfile(id: ID!, input: UpdateProfileInput!): StudentProfile!
    createChecklist(profileId: ID!, programId: ID!): ChecklistPayload!
    updateChecklistItem(input: UpdateChecklistItemInput!): ChecklistPayload!
  }
`
