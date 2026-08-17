/**
 * In-memory store.
 *
 * Programmes are read-only seed data. Profiles and checklists live in Maps for
 * the lifetime of the server process, which is enough for the exercise and is
 * called out as a limitation in the README. See DECISIONS.txt entry 8.
 *
 * The store is created by a factory rather than exported as a module singleton,
 * so tests get a clean instance with an injected clock and id factory instead of
 * having to reset shared state between cases.
 *
 * Note what is stored for a checklist: only status, notes, and a timestamp per
 * requirement. Due dates, scores, and timeline events are never written down.
 */

import { randomUUID } from 'node:crypto'
import type {
  ChecklistItemState,
  Program,
  ProgramFilter,
  ProgramPage,
  StudentProfile,
} from '#shared/types'
import type { CreateProfileInput, UpdateProfileInput } from '#shared/schemas'
import seedPrograms from '../data/programs.json'

export const DEFAULT_PAGE_SIZE = 10

export interface ChecklistRecord {
  id: string
  profileId: string
  programId: string
  createdAt: string
  /** Keyed by requirement id. */
  states: Record<string, ChecklistItemState>
}

export interface StoreOptions {
  clock?: () => Date
  idFactory?: (prefix: string) => string
  programs?: Program[]
}

export interface ChecklistItemPatch {
  status?: ChecklistItemState['status'] | null
  notes?: string | null
}

export function createStore(options: StoreOptions = {}) {
  const clock = options.clock ?? (() => new Date())
  const idFactory = options.idFactory ?? ((prefix) => `${prefix}-${randomUUID()}`)
  const programs = options.programs ?? (seedPrograms as Program[])

  const profiles = new Map<string, StudentProfile>()
  const checklists = new Map<string, ChecklistRecord>()

  const checklistKey = (profileId: string, programId: string) =>
    `${profileId}::${programId}`

  function listPrograms(
    filter: ProgramFilter | null | undefined,
    limit: number,
    offset: number,
  ): ProgramPage {
    const search = filter?.search?.trim().toLowerCase()

    const matched = programs.filter((program) => {
      if (filter?.degreeType && program.degreeType !== filter.degreeType) {
        return false
      }

      if (
        filter?.country &&
        program.country.toLowerCase() !== filter.country.trim().toLowerCase()
      ) {
        return false
      }

      if (
        filter?.deadlineBefore &&
        program.applicationDeadline >= filter.deadlineBefore
      ) {
        return false
      }

      if (search) {
        const haystack =
          `${program.name} ${program.institution} ${program.country}`.toLowerCase()

        if (!haystack.includes(search)) return false
      }

      return true
    })

    // Soonest deadline first, since that is the ordering a student cares about.
    const sorted = [...matched].sort((a, b) =>
      a.applicationDeadline === b.applicationDeadline
        ? a.name.localeCompare(b.name)
        : a.applicationDeadline < b.applicationDeadline
          ? -1
          : 1,
    )

    const items = sorted.slice(offset, offset + limit)

    return {
      items,
      total: sorted.length,
      limit,
      offset,
      hasMore: offset + items.length < sorted.length,
    }
  }

  function getProgram(id: string): Program | null {
    return programs.find((program) => program.id === id) ?? null
  }

  function getProfile(id: string): StudentProfile | null {
    return profiles.get(id) ?? null
  }

  function createProfile(input: CreateProfileInput): StudentProfile {
    const timestamp = clock().toISOString()

    const profile: StudentProfile = {
      id: idFactory('profile'),
      name: input.name,
      email: input.email,
      educationLevel: input.educationLevel,
      gpa: input.gpa ?? null,
      testScores: input.testScores ?? [],
      targetTerm: input.targetTerm,
      createdAt: timestamp,
      updatedAt: timestamp,
    }

    profiles.set(profile.id, profile)

    return profile
  }

  function updateProfile(
    id: string,
    input: UpdateProfileInput,
  ): StudentProfile | null {
    const existing = profiles.get(id)

    if (!existing) return null

    // Only keys the caller actually sent are applied, so a partial update never
    // blanks a field the form did not include.
    const updated: StudentProfile = {
      ...existing,
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.email !== undefined ? { email: input.email } : {}),
      ...(input.educationLevel !== undefined
        ? { educationLevel: input.educationLevel }
        : {}),
      ...(input.gpa !== undefined ? { gpa: input.gpa ?? null } : {}),
      ...(input.testScores !== undefined
        ? { testScores: input.testScores ?? [] }
        : {}),
      ...(input.targetTerm !== undefined
        ? { targetTerm: input.targetTerm }
        : {}),
      updatedAt: clock().toISOString(),
    }

    profiles.set(id, updated)

    return updated
  }

  function getChecklist(
    profileId: string,
    programId: string,
  ): ChecklistRecord | null {
    return checklists.get(checklistKey(profileId, programId)) ?? null
  }

  /** Returns the existing checklist, or creates an empty one. Never resets progress. */
  function ensureChecklist(
    profileId: string,
    programId: string,
  ): ChecklistRecord {
    const key = checklistKey(profileId, programId)
    const existing = checklists.get(key)

    if (existing) return existing

    const record: ChecklistRecord = {
      id: idFactory('checklist'),
      profileId,
      programId,
      createdAt: clock().toISOString(),
      states: {},
    }

    checklists.set(key, record)

    return record
  }

  function setChecklistItemState(
    profileId: string,
    programId: string,
    requirementId: string,
    patch: ChecklistItemPatch,
  ): ChecklistRecord {
    const record = ensureChecklist(profileId, programId)
    const previous = record.states[requirementId]

    record.states[requirementId] = {
      status: patch.status ?? previous?.status ?? 'NOT_STARTED',
      notes: patch.notes !== undefined ? patch.notes : (previous?.notes ?? null),
      updatedAt: clock().toISOString(),
    }

    return record
  }

  /** Every checklist belonging to a profile. Used by the multi-programme comparison. */
  function listChecklistsForProfile(profileId: string): ChecklistRecord[] {
    return [...checklists.values()].filter(
      (record) => record.profileId === profileId,
    )
  }

  return {
    listPrograms,
    getProgram,
    getProfile,
    createProfile,
    updateProfile,
    getChecklist,
    ensureChecklist,
    setChecklistItemState,
    listChecklistsForProfile,
  }
}

export type Store = ReturnType<typeof createStore>
