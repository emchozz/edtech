import { describe, it, expect } from 'vitest'
import type { ChecklistItemState, Program } from '../../shared/types'
import {
  buildChecklistItems,
  buildTimeline,
  computeReadiness,
  selectNextMilestones,
} from '../../server/domain/readiness'

/**
 * Deliberately small fixture rather than the seed file, so these tests do not
 * break when the seed data changes.
 *
 * Deadline 2027-01-15. Offsets give:
 *   transcript (required, ACADEMIC)   45 -> 2026-12-01
 *   ielts      (required, TESTING)    60 -> 2026-11-16
 *   essay      (required, ESSAY)      21 -> 2026-12-25
 *   portfolio  (optional, ESSAY)      14 -> 2027-01-01
 */
const program: Program = {
  id: 'prg-test',
  name: 'MSc Test',
  institution: 'Test University',
  country: 'United Kingdom',
  degreeType: 'MASTERS',
  applicationDeadline: '2027-01-15',
  targetTerm: 'Autumn 2027',
  requirements: [
    {
      id: 'req-transcript',
      type: 'ACADEMIC',
      title: 'Transcript',
      description: 'Certified transcript.',
      dueOffsetDays: 45,
      required: true,
      evidenceType: 'DOCUMENT',
    },
    {
      id: 'req-ielts',
      type: 'TESTING',
      title: 'IELTS',
      description: 'Overall 7.0.',
      dueOffsetDays: 60,
      required: true,
      evidenceType: 'SCORE_REPORT',
    },
    {
      id: 'req-essay',
      type: 'ESSAY',
      title: 'Personal statement',
      description: '500 words.',
      dueOffsetDays: 21,
      required: true,
      evidenceType: 'TEXT',
    },
    {
      id: 'req-portfolio',
      type: 'ESSAY',
      title: 'Portfolio',
      description: 'Optional link.',
      dueOffsetDays: 14,
      required: false,
      evidenceType: 'LINK',
    },
  ],
}

const state = (
  status: ChecklistItemState['status'],
  notes: string | null = null,
): ChecklistItemState => ({
  status,
  notes,
  updatedAt: '2026-08-17T00:00:00.000Z',
})

describe('buildChecklistItems', () => {
  it('returns one item per requirement, in requirement order', () => {
    const items = buildChecklistItems(program, {})

    expect(items.map((i) => i.requirementId)).toEqual([
      'req-transcript',
      'req-ielts',
      'req-essay',
      'req-portfolio',
    ])
  })

  it('defaults a requirement with no stored state to NOT_STARTED', () => {
    const items = buildChecklistItems(program, {})

    expect(items[0]!.status).toBe('NOT_STARTED')
    expect(items[0]!.notes).toBeNull()
    expect(items[0]!.updatedAt).toBeNull()
  })

  it('carries stored status and notes onto the item', () => {
    const items = buildChecklistItems(program, {
      'req-ielts': state('COMPLETE', 'Sat on 3 June, 7.5 overall.'),
    })
    const ielts = items.find((i) => i.requirementId === 'req-ielts')!

    expect(ielts.status).toBe('COMPLETE')
    expect(ielts.notes).toBe('Sat on 3 June, 7.5 overall.')
    expect(ielts.updatedAt).toBe('2026-08-17T00:00:00.000Z')
  })

  it('derives the due date from the deadline and the offset', () => {
    const items = buildChecklistItems(program, {})

    expect(items.find((i) => i.requirementId === 'req-transcript')!.dueDate).toBe(
      '2026-12-01',
    )
    expect(items.find((i) => i.requirementId === 'req-ielts')!.dueDate).toBe(
      '2026-11-16',
    )
  })

  it('ignores stored state for a requirement the programme no longer has', () => {
    const items = buildChecklistItems(program, {
      'req-removed': state('COMPLETE'),
    })

    expect(items).toHaveLength(4)
    expect(items.some((i) => i.requirementId === 'req-removed')).toBe(false)
  })
})

describe('computeReadiness', () => {
  it('scores zero when nothing is complete', () => {
    const items = buildChecklistItems(program, {})
    const readiness = computeReadiness(program, items)

    expect(readiness.readinessScore).toBe(0)
    expect(readiness.completedRequired).toBe(0)
    expect(readiness.totalRequired).toBe(3)
  })

  it('counts only required requirements towards the score', () => {
    const items = buildChecklistItems(program, {
      'req-portfolio': state('COMPLETE'),
    })
    const readiness = computeReadiness(program, items)

    expect(readiness.completedRequired).toBe(0)
    expect(readiness.readinessScore).toBe(0)
  })

  it('scores one when every required requirement is complete', () => {
    const items = buildChecklistItems(program, {
      'req-transcript': state('COMPLETE'),
      'req-ielts': state('COMPLETE'),
      'req-essay': state('COMPLETE'),
    })
    const readiness = computeReadiness(program, items)

    expect(readiness.readinessScore).toBe(1)
    expect(readiness.completedRequired).toBe(3)
  })

  it('rounds a recurring fraction to four decimal places', () => {
    const items = buildChecklistItems(program, {
      'req-transcript': state('COMPLETE'),
      'req-ielts': state('COMPLETE'),
    })

    expect(computeReadiness(program, items).readinessScore).toBe(0.6667)
  })

  it('does not count IN_PROGRESS as complete', () => {
    const items = buildChecklistItems(program, {
      'req-transcript': state('IN_PROGRESS'),
    })

    expect(computeReadiness(program, items).completedRequired).toBe(0)
  })

  it('scores one when a programme has no required requirements', () => {
    const optionalOnly: Program = {
      ...program,
      requirements: program.requirements.filter((r) => !r.required),
    }
    const items = buildChecklistItems(optionalOnly, {})
    const readiness = computeReadiness(optionalOnly, items)

    expect(readiness.totalRequired).toBe(0)
    expect(readiness.readinessScore).toBe(1)
  })

  it('lists every requirement that is not complete as missing', () => {
    const items = buildChecklistItems(program, {
      'req-transcript': state('COMPLETE'),
    })
    const { missingRequirements } = computeReadiness(program, items)

    expect(missingRequirements.map((m) => m.requirementId)).not.toContain(
      'req-transcript',
    )
    expect(missingRequirements).toHaveLength(3)
  })

  it('orders missing requirements with required first, then by due date', () => {
    const items = buildChecklistItems(program, {})
    const { missingRequirements } = computeReadiness(program, items)

    expect(missingRequirements.map((m) => m.requirementId)).toEqual([
      'req-ielts', // required, 2026-11-16
      'req-transcript', // required, 2026-12-01
      'req-essay', // required, 2026-12-25
      'req-portfolio', // optional, 2027-01-01
    ])
  })

  it('drops a requirement from missing as soon as it is marked complete', () => {
    const before = computeReadiness(program, buildChecklistItems(program, {}))
    const after = computeReadiness(
      program,
      buildChecklistItems(program, { 'req-ielts': state('COMPLETE') }),
    )

    expect(before.missingRequirements).toHaveLength(4)
    expect(after.missingRequirements).toHaveLength(3)
    expect(after.missingRequirements.map((m) => m.requirementId)).not.toContain(
      'req-ielts',
    )
  })
})

describe('buildTimeline', () => {
  const now = '2026-11-20'

  it('orders events chronologically', () => {
    const events = buildTimeline(program, buildChecklistItems(program, {}), now)
    const dates = events.map((e) => e.date)

    expect(dates).toEqual([...dates].sort())
  })

  it('includes the application deadline as its own milestone', () => {
    const events = buildTimeline(program, buildChecklistItems(program, {}), now)
    const deadline = events.find((e) => e.relatedRequirementId === null)

    expect(deadline).toBeDefined()
    expect(deadline!.date).toBe('2027-01-15')
    expect(deadline!.title).toMatch(/deadline/i)
  })

  it('marks a past due date as OVERDUE', () => {
    const events = buildTimeline(program, buildChecklistItems(program, {}), now)
    const ielts = events.find((e) => e.relatedRequirementId === 'req-ielts')!

    // due 2026-11-16, now 2026-11-20
    expect(ielts.status).toBe('OVERDUE')
  })

  it('marks a completed requirement as COMPLETE even when its date has passed', () => {
    const items = buildChecklistItems(program, { 'req-ielts': state('COMPLETE') })
    const events = buildTimeline(program, items, now)
    const ielts = events.find((e) => e.relatedRequirementId === 'req-ielts')!

    expect(ielts.status).toBe('COMPLETE')
  })

  it('marks a date within the next fourteen days as DUE_SOON', () => {
    const events = buildTimeline(program, buildChecklistItems(program, {}), now)
    const transcript = events.find(
      (e) => e.relatedRequirementId === 'req-transcript',
    )!

    // due 2026-12-01, now 2026-11-20, so eleven days away
    expect(transcript.status).toBe('DUE_SOON')
  })

  it('marks a date beyond fourteen days as UPCOMING', () => {
    const events = buildTimeline(program, buildChecklistItems(program, {}), now)
    const essay = events.find((e) => e.relatedRequirementId === 'req-essay')!

    // due 2026-12-25, now 2026-11-20, so thirty-five days away
    expect(essay.status).toBe('UPCOMING')
  })
})

describe('selectNextMilestones', () => {
  const now = '2026-11-20'

  it('excludes completed milestones', () => {
    const items = buildChecklistItems(program, { 'req-ielts': state('COMPLETE') })
    const next = selectNextMilestones(buildTimeline(program, items, now))

    expect(next.some((e) => e.relatedRequirementId === 'req-ielts')).toBe(false)
  })

  it('keeps chronological order', () => {
    const next = selectNextMilestones(
      buildTimeline(program, buildChecklistItems(program, {}), now),
    )
    const dates = next.map((e) => e.date)

    expect(dates).toEqual([...dates].sort())
  })

  it('caps the list at the requested limit', () => {
    const next = selectNextMilestones(
      buildTimeline(program, buildChecklistItems(program, {}), now),
      2,
    )

    expect(next).toHaveLength(2)
  })
})
