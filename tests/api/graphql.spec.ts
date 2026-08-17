import { describe, it, expect } from 'vitest'
import { createTestServer } from '../helpers/testServer'

const CREATE_PROFILE = /* GraphQL */ `
  mutation CreateProfile($input: CreateProfileInput!) {
    createProfile(input: $input) {
      id
      name
      email
      educationLevel
      gpa
      targetTerm
      testScores {
        label
        score
      }
    }
  }
`

const CREATE_CHECKLIST = /* GraphQL */ `
  mutation CreateChecklist($profileId: ID!, $programId: ID!) {
    createChecklist(profileId: $profileId, programId: $programId) {
      checklist {
        id
        items {
          requirementId
          status
          dueDate
          notes
          requirement {
            title
            type
            required
          }
        }
      }
      readiness {
        readinessScore
        completedRequired
        totalRequired
        missingRequirements {
          requirementId
        }
      }
      timeline {
        date
      }
    }
  }
`

const UPDATE_ITEM = /* GraphQL */ `
  mutation UpdateItem($input: UpdateChecklistItemInput!) {
    updateChecklistItem(input: $input) {
      checklist {
        items {
          requirementId
          status
          notes
        }
      }
      readiness {
        readinessScore
        completedRequired
        missingRequirements {
          requirementId
        }
      }
    }
  }
`

const validProfile = {
  name: 'Amara Okafor',
  email: 'amara.okafor@example.com',
  educationLevel: 'BACHELORS',
  gpa: 3.6,
  targetTerm: 'Autumn 2027',
  testScores: [{ label: 'IELTS', score: 7.5 }],
}

const PROGRAM_ID = 'prg-ucl-msc-cs'

async function seedProfile(server: ReturnType<typeof createTestServer>) {
  const data = await server.expectData<{ createProfile: { id: string } }>(
    CREATE_PROFILE,
    { input: validProfile },
  )

  return data.createProfile.id
}

describe('programs query', () => {
  it('returns a page with total and paging metadata', async () => {
    const server = createTestServer()

    const data = await server.expectData(/* GraphQL */ `
      query {
        programs(pagination: { limit: 2, offset: 0 }) {
          items {
            id
            name
            institution
          }
          total
          limit
          offset
          hasMore
        }
      }
    `)

    expect(data.programs.items).toHaveLength(2)
    expect(data.programs.total).toBe(5)
    expect(data.programs.hasMore).toBe(true)
  })

  it('reports hasMore false on the last page', async () => {
    const server = createTestServer()

    const data = await server.expectData(/* GraphQL */ `
      query {
        programs(pagination: { limit: 2, offset: 4 }) {
          items {
            id
          }
          hasMore
        }
      }
    `)

    expect(data.programs.items).toHaveLength(1)
    expect(data.programs.hasMore).toBe(false)
  })

  it('filters by degree type', async () => {
    const server = createTestServer()

    const data = await server.expectData(/* GraphQL */ `
      query {
        programs(filter: { degreeType: PHD }) {
          items {
            id
            degreeType
          }
          total
        }
      }
    `)

    expect(data.programs.total).toBe(1)
    expect(data.programs.items[0].degreeType).toBe('PHD')
  })

  it('searches across programme and institution name, case insensitively', async () => {
    const server = createTestServer()

    const data = await server.expectData(/* GraphQL */ `
      query {
        programs(filter: { search: "edinburgh" }) {
          items {
            institution
          }
          total
        }
      }
    `)

    expect(data.programs.total).toBe(1)
    expect(data.programs.items[0].institution).toBe('University of Edinburgh')
  })

  it('rejects a limit above the allowed maximum', async () => {
    const server = createTestServer()

    const result = await server.execute(/* GraphQL */ `
      query {
        programs(pagination: { limit: 500 }) {
          total
        }
      }
    `)

    expect(result.errors?.[0]?.extensions?.code).toBe('BAD_USER_INPUT')
  })
})

describe('program query', () => {
  it('returns a programme with its requirements', async () => {
    const server = createTestServer()

    const data = await server.expectData(
      /* GraphQL */ `
        query Program($id: ID!) {
          program(id: $id) {
            id
            name
            applicationDeadline
            requirements {
              id
              type
              dueOffsetDays
              required
              evidenceType
            }
          }
        }
      `,
      { id: PROGRAM_ID },
    )

    expect(data.program.applicationDeadline).toBe('2027-01-15')
    expect(data.program.requirements.length).toBeGreaterThan(0)
  })

  it('returns null for an unknown programme rather than erroring', async () => {
    const server = createTestServer()

    const data = await server.expectData(
      /* GraphQL */ `
        query Program($id: ID!) {
          program(id: $id) {
            id
          }
        }
      `,
      { id: 'prg-does-not-exist' },
    )

    expect(data.program).toBeNull()
  })
})

describe('createProfile', () => {
  it('creates a profile and echoes the stored values', async () => {
    const server = createTestServer()

    const data = await server.expectData(CREATE_PROFILE, {
      input: validProfile,
    })

    expect(data.createProfile.id).toBeTruthy()
    expect(data.createProfile.email).toBe('amara.okafor@example.com')
    expect(data.createProfile.testScores).toEqual([
      { label: 'IELTS', score: 7.5 },
    ])
  })

  it('rejects a malformed email with a field level issue', async () => {
    const server = createTestServer()

    const result = await server.execute(CREATE_PROFILE, {
      input: { ...validProfile, email: 'not-an-email' },
    })

    const error = result.errors?.[0]
    expect(error?.extensions?.code).toBe('BAD_USER_INPUT')
    expect(error?.extensions?.issues).toEqual([
      expect.objectContaining({ path: 'email' }),
    ])
  })

  it('rejects a GPA outside the accepted range', async () => {
    const server = createTestServer()

    const result = await server.execute(CREATE_PROFILE, {
      input: { ...validProfile, gpa: 9 },
    })

    expect(result.errors?.[0]?.extensions?.code).toBe('BAD_USER_INPUT')
  })

  it('rejects a blank name', async () => {
    const server = createTestServer()

    const result = await server.execute(CREATE_PROFILE, {
      input: { ...validProfile, name: '   ' },
    })

    expect(result.errors?.[0]?.extensions?.code).toBe('BAD_USER_INPUT')
  })

  it('rejects two test scores sharing a label', async () => {
    const server = createTestServer()

    const result = await server.execute(CREATE_PROFILE, {
      input: {
        ...validProfile,
        testScores: [
          { label: 'IELTS', score: 8 },
          { label: 'IELTS', score: 6 },
        ],
      },
    })

    const error = result.errors?.[0]
    expect(error?.extensions?.code).toBe('BAD_USER_INPUT')
    expect(error?.extensions?.issues).toEqual([
      expect.objectContaining({ path: 'testScores' }),
    ])
  })

  it('treats labels differing only by case or padding as duplicates', async () => {
    const server = createTestServer()

    const result = await server.execute(CREATE_PROFILE, {
      input: {
        ...validProfile,
        testScores: [
          { label: 'IELTS', score: 8 },
          { label: '  ielts  ', score: 6 },
        ],
      },
    })

    expect(result.errors?.[0]?.extensions?.code).toBe('BAD_USER_INPUT')
  })

  it('names the repeated label in the error message', async () => {
    const server = createTestServer()

    const result = await server.execute(CREATE_PROFILE, {
      input: {
        ...validProfile,
        testScores: [
          { label: 'TOEFL', score: 100 },
          { label: 'TOEFL', score: 95 },
        ],
      },
    })

    expect(result.errors?.[0]?.extensions?.issues).toEqual([
      expect.objectContaining({ message: expect.stringContaining('TOEFL') }),
    ])
  })

  it('accepts several test scores with distinct labels', async () => {
    const server = createTestServer()

    const data = await server.expectData(CREATE_PROFILE, {
      input: {
        ...validProfile,
        testScores: [
          { label: 'IELTS', score: 8 },
          { label: 'GRE', score: 320 },
        ],
      },
    })

    expect(data.createProfile.testScores).toHaveLength(2)
  })

  it('accepts a profile with no GPA and no test scores', async () => {
    const server = createTestServer()

    const data = await server.expectData(CREATE_PROFILE, {
      input: {
        name: 'Jae Park',
        email: 'jae.park@example.com',
        educationLevel: 'HIGH_SCHOOL',
        targetTerm: 'Autumn 2027',
      },
    })

    expect(data.createProfile.gpa).toBeNull()
    expect(data.createProfile.testScores).toEqual([])
  })
})

describe('updateProfile', () => {
  it('applies a partial update and leaves other fields alone', async () => {
    const server = createTestServer()
    const profileId = await seedProfile(server)

    const data = await server.expectData(
      /* GraphQL */ `
        mutation Update($id: ID!, $input: UpdateProfileInput!) {
          updateProfile(id: $id, input: $input) {
            name
            email
            gpa
          }
        }
      `,
      { id: profileId, input: { gpa: 3.9 } },
    )

    expect(data.updateProfile.gpa).toBe(3.9)
    expect(data.updateProfile.name).toBe('Amara Okafor')
  })

  it('reports NOT_FOUND for an unknown profile', async () => {
    const server = createTestServer()

    const result = await server.execute(
      /* GraphQL */ `
        mutation Update($id: ID!, $input: UpdateProfileInput!) {
          updateProfile(id: $id, input: $input) {
            id
          }
        }
      `,
      { id: 'profile-missing', input: { gpa: 3.9 } },
    )

    expect(result.errors?.[0]?.extensions?.code).toBe('NOT_FOUND')
  })

  it('rejects duplicate test score labels on update too', async () => {
    const server = createTestServer()
    const profileId = await seedProfile(server)

    const result = await server.execute(
      /* GraphQL */ `
        mutation Update($id: ID!, $input: UpdateProfileInput!) {
          updateProfile(id: $id, input: $input) {
            id
          }
        }
      `,
      {
        id: profileId,
        input: {
          testScores: [
            { label: 'IELTS', score: 8 },
            { label: 'IELTS', score: 6 },
          ],
        },
      },
    )

    expect(result.errors?.[0]?.extensions?.code).toBe('BAD_USER_INPUT')
  })
})

describe('createChecklist', () => {
  it('generates one item per requirement with computed due dates', async () => {
    const server = createTestServer()
    const profileId = await seedProfile(server)

    const data = await server.expectData(CREATE_CHECKLIST, {
      profileId,
      programId: PROGRAM_ID,
    })

    const items = data.createChecklist.checklist.items
    expect(items).toHaveLength(7)
    expect(items.every((i: any) => i.status === 'NOT_STARTED')).toBe(true)

    const transcript = items.find(
      (i: any) => i.requirementId === 'req-ucl-cs-transcript',
    )
    // deadline 2027-01-15 minus 45 days
    expect(transcript.dueDate).toBe('2026-12-01')
  })

  it('starts at a readiness score of zero with every requirement missing', async () => {
    const server = createTestServer()
    const profileId = await seedProfile(server)

    const data = await server.expectData(CREATE_CHECKLIST, {
      profileId,
      programId: PROGRAM_ID,
    })

    expect(data.createChecklist.readiness.readinessScore).toBe(0)
    expect(data.createChecklist.readiness.totalRequired).toBe(6)
    expect(data.createChecklist.readiness.missingRequirements).toHaveLength(7)
  })

  it('returns a chronologically ordered timeline', async () => {
    const server = createTestServer()
    const profileId = await seedProfile(server)

    const data = await server.expectData(CREATE_CHECKLIST, {
      profileId,
      programId: PROGRAM_ID,
    })

    const dates = data.createChecklist.timeline.map((e: any) => e.date)
    expect(dates).toEqual([...dates].sort())
  })

  it('is idempotent, so revisiting does not wipe existing progress', async () => {
    const server = createTestServer()
    const profileId = await seedProfile(server)

    await server.expectData(CREATE_CHECKLIST, { profileId, programId: PROGRAM_ID })
    await server.expectData(UPDATE_ITEM, {
      input: {
        profileId,
        programId: PROGRAM_ID,
        requirementId: 'req-ucl-cs-ielts',
        status: 'COMPLETE',
      },
    })

    const again = await server.expectData(CREATE_CHECKLIST, {
      profileId,
      programId: PROGRAM_ID,
    })
    const ielts = again.createChecklist.checklist.items.find(
      (i: any) => i.requirementId === 'req-ucl-cs-ielts',
    )

    expect(ielts.status).toBe('COMPLETE')
  })

  it('reports NOT_FOUND for an unknown profile', async () => {
    const server = createTestServer()

    const result = await server.execute(CREATE_CHECKLIST, {
      profileId: 'profile-missing',
      programId: PROGRAM_ID,
    })

    expect(result.errors?.[0]?.extensions?.code).toBe('NOT_FOUND')
  })

  it('reports NOT_FOUND for an unknown programme', async () => {
    const server = createTestServer()
    const profileId = await seedProfile(server)

    const result = await server.execute(CREATE_CHECKLIST, {
      profileId,
      programId: 'prg-missing',
    })

    expect(result.errors?.[0]?.extensions?.code).toBe('NOT_FOUND')
  })
})

describe('updateChecklistItem', () => {
  it('marks an item complete and returns the recomputed readiness in one round trip', async () => {
    const server = createTestServer()
    const profileId = await seedProfile(server)
    await server.expectData(CREATE_CHECKLIST, { profileId, programId: PROGRAM_ID })

    const data = await server.expectData(UPDATE_ITEM, {
      input: {
        profileId,
        programId: PROGRAM_ID,
        requirementId: 'req-ucl-cs-ielts',
        status: 'COMPLETE',
        notes: 'Sat on 3 June, 7.5 overall.',
      },
    })

    const item = data.updateChecklistItem.checklist.items.find(
      (i: any) => i.requirementId === 'req-ucl-cs-ielts',
    )
    expect(item.status).toBe('COMPLETE')
    expect(item.notes).toBe('Sat on 3 June, 7.5 overall.')

    // one of six required requirements
    expect(data.updateChecklistItem.readiness.completedRequired).toBe(1)
    expect(data.updateChecklistItem.readiness.readinessScore).toBe(0.1667)
  })

  it('removes the requirement from the missing list immediately', async () => {
    const server = createTestServer()
    const profileId = await seedProfile(server)
    await server.expectData(CREATE_CHECKLIST, { profileId, programId: PROGRAM_ID })

    const data = await server.expectData(UPDATE_ITEM, {
      input: {
        profileId,
        programId: PROGRAM_ID,
        requirementId: 'req-ucl-cs-ielts',
        status: 'COMPLETE',
      },
    })

    const missing = data.updateChecklistItem.readiness.missingRequirements.map(
      (m: any) => m.requirementId,
    )
    expect(missing).not.toContain('req-ucl-cs-ielts')
    expect(missing).toHaveLength(6)
  })

  it('puts the requirement back into the missing list when it is un-completed', async () => {
    const server = createTestServer()
    const profileId = await seedProfile(server)
    await server.expectData(CREATE_CHECKLIST, { profileId, programId: PROGRAM_ID })

    const input = {
      profileId,
      programId: PROGRAM_ID,
      requirementId: 'req-ucl-cs-ielts',
    }
    await server.expectData(UPDATE_ITEM, {
      input: { ...input, status: 'COMPLETE' },
    })
    const data = await server.expectData(UPDATE_ITEM, {
      input: { ...input, status: 'IN_PROGRESS' },
    })

    expect(data.updateChecklistItem.readiness.completedRequired).toBe(0)
    expect(
      data.updateChecklistItem.readiness.missingRequirements.map(
        (m: any) => m.requirementId,
      ),
    ).toContain('req-ucl-cs-ielts')
  })

  it('updates notes without touching the status', async () => {
    const server = createTestServer()
    const profileId = await seedProfile(server)
    await server.expectData(CREATE_CHECKLIST, { profileId, programId: PROGRAM_ID })

    const input = {
      profileId,
      programId: PROGRAM_ID,
      requirementId: 'req-ucl-cs-ielts',
    }
    await server.expectData(UPDATE_ITEM, {
      input: { ...input, status: 'IN_PROGRESS' },
    })
    const data = await server.expectData(UPDATE_ITEM, {
      input: { ...input, notes: 'Booked for 12 September.' },
    })

    const item = data.updateChecklistItem.checklist.items.find(
      (i: any) => i.requirementId === 'req-ucl-cs-ielts',
    )
    expect(item.status).toBe('IN_PROGRESS')
    expect(item.notes).toBe('Booked for 12 September.')
  })

  it('creates the checklist on demand when none exists yet', async () => {
    const server = createTestServer()
    const profileId = await seedProfile(server)

    const data = await server.expectData(UPDATE_ITEM, {
      input: {
        profileId,
        programId: PROGRAM_ID,
        requirementId: 'req-ucl-cs-ielts',
        status: 'COMPLETE',
      },
    })

    expect(data.updateChecklistItem.readiness.completedRequired).toBe(1)
  })

  it('rejects a requirement that does not belong to the programme', async () => {
    const server = createTestServer()
    const profileId = await seedProfile(server)

    const result = await server.execute(UPDATE_ITEM, {
      input: {
        profileId,
        programId: PROGRAM_ID,
        requirementId: 'req-edin-edu-toefl',
        status: 'COMPLETE',
      },
    })

    expect(result.errors?.[0]?.extensions?.code).toBe('NOT_FOUND')
  })

  it('rejects an update that changes nothing', async () => {
    const server = createTestServer()
    const profileId = await seedProfile(server)

    const result = await server.execute(UPDATE_ITEM, {
      input: {
        profileId,
        programId: PROGRAM_ID,
        requirementId: 'req-ucl-cs-ielts',
      },
    })

    expect(result.errors?.[0]?.extensions?.code).toBe('BAD_USER_INPUT')
  })

  it('rejects notes beyond the length limit', async () => {
    const server = createTestServer()
    const profileId = await seedProfile(server)

    const result = await server.execute(UPDATE_ITEM, {
      input: {
        profileId,
        programId: PROGRAM_ID,
        requirementId: 'req-ucl-cs-ielts',
        notes: 'x'.repeat(2001),
      },
    })

    expect(result.errors?.[0]?.extensions?.code).toBe('BAD_USER_INPUT')
  })
})

describe('readiness and timeline queries', () => {
  const READINESS = /* GraphQL */ `
    query Readiness($profileId: ID!, $programId: ID!) {
      readiness(profileId: $profileId, programId: $programId) {
        readinessScore
        totalRequired
        completedRequired
        missingRequirements {
          requirementId
          required
        }
        nextMilestones {
          date
          status
        }
      }
    }
  `

  it('computes readiness before any checklist has been created', async () => {
    const server = createTestServer()
    const profileId = await seedProfile(server)

    const data = await server.expectData(READINESS, {
      profileId,
      programId: PROGRAM_ID,
    })

    expect(data.readiness.readinessScore).toBe(0)
    expect(data.readiness.missingRequirements).toHaveLength(7)
  })

  it('reflects an earlier update when the checklist is revisited', async () => {
    const server = createTestServer()
    const profileId = await seedProfile(server)
    await server.expectData(UPDATE_ITEM, {
      input: {
        profileId,
        programId: PROGRAM_ID,
        requirementId: 'req-ucl-cs-ielts',
        status: 'COMPLETE',
      },
    })

    const data = await server.expectData(READINESS, {
      profileId,
      programId: PROGRAM_ID,
    })

    expect(data.readiness.completedRequired).toBe(1)
  })

  it('orders missing requirements with required ones first', async () => {
    const server = createTestServer()
    const profileId = await seedProfile(server)

    const data = await server.expectData(READINESS, {
      profileId,
      programId: PROGRAM_ID,
    })

    const flags = data.readiness.missingRequirements.map((m: any) => m.required)
    expect(flags).toEqual([...flags].sort((a, b) => Number(b) - Number(a)))
  })

  it('caps next milestones at five and excludes completed ones', async () => {
    const server = createTestServer()
    const profileId = await seedProfile(server)

    const data = await server.expectData(READINESS, {
      profileId,
      programId: PROGRAM_ID,
    })

    expect(data.readiness.nextMilestones.length).toBeLessThanOrEqual(5)
    expect(
      data.readiness.nextMilestones.every((m: any) => m.status !== 'COMPLETE'),
    ).toBe(true)
  })

  it('returns the full timeline in chronological order', async () => {
    const server = createTestServer()
    const profileId = await seedProfile(server)

    const data = await server.expectData(
      /* GraphQL */ `
        query Timeline($profileId: ID!, $programId: ID!) {
          timeline(profileId: $profileId, programId: $programId) {
            id
            title
            date
            status
            relatedRequirementId
          }
        }
      `,
      { profileId, programId: PROGRAM_ID },
    )

    const dates = data.timeline.map((e: any) => e.date)
    expect(dates).toEqual([...dates].sort())
    // seven requirements plus the application deadline itself
    expect(data.timeline).toHaveLength(8)
  })
})
