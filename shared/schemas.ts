/**
 * Zod schemas for every input the API accepts.
 *
 * These live in shared/ so the Nuxt forms validate against exactly the same
 * rules as the resolvers. The client check is for feedback only. The server
 * re-validates every input, because a client-side check is a convenience, not
 * a control. See DECISIONS.txt entry 7.
 */

import { z } from 'zod'

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/

export const MAX_PAGE_SIZE = 50
export const MAX_NOTES_LENGTH = 2000

export const degreeTypeSchema = z.enum([
  'BACHELORS',
  'MASTERS',
  'PHD',
  'CERTIFICATE',
])

export const educationLevelSchema = z.enum([
  'HIGH_SCHOOL',
  'BACHELORS',
  'MASTERS',
  'DOCTORATE',
  'OTHER',
])

export const checklistItemStatusSchema = z.enum([
  'NOT_STARTED',
  'IN_PROGRESS',
  'COMPLETE',
])

export const testScoreSchema = z.object({
  label: z
    .string()
    .trim()
    .min(1, 'Give the test a name')
    .max(60, 'Test name must be 60 characters or fewer'),
  score: z
    .number('Enter the score as a number')
    .min(0, 'Score cannot be negative')
    .max(1000, 'Score looks too high, check the value'),
})

export const createProfileSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Enter your full name')
    .max(120, 'Name must be 120 characters or fewer'),
  email: z.email('Enter a valid email address'),
  educationLevel: educationLevelSchema,
  gpa: z
    .number('Enter your GPA as a number')
    .min(0, 'GPA cannot be negative')
    .max(5, 'GPA must be 5.0 or lower')
    .nullish(),
  testScores: z
    .array(testScoreSchema)
    .max(10, 'Ten test scores is the maximum')
    // One label, one score. Two rows sharing a label leave no answer to "which
    // score counts", and nothing downstream could resolve it. Comparison is on
    // the trimmed, lowercased label, so "IELTS" and " ielts " collide.
    .superRefine((scores, ctx) => {
      const seen = new Set<string>()

      for (const score of scores) {
        const key = score.label.trim().toLowerCase()

        if (seen.has(key)) {
          ctx.addIssue({
            code: 'custom',
            message: `You have listed ${score.label} twice. Keep one score per test.`,
          })
          return
        }

        seen.add(key)
      }
    })
    .nullish(),
  targetTerm: z
    .string()
    .trim()
    .min(2, 'Enter the term you are applying for')
    .max(60, 'Target term must be 60 characters or fewer'),
})

export const updateProfileSchema = createProfileSchema
  .partial()
  .refine((value) => Object.values(value).some((v) => v !== undefined), {
    message: 'Provide at least one field to update',
  })

export const programFilterSchema = z.object({
  search: z.string().trim().max(120, 'Search term is too long').nullish(),
  degreeType: degreeTypeSchema.nullish(),
  country: z.string().trim().max(120).nullish(),
  deadlineBefore: z
    .string()
    .regex(ISO_DATE, 'Use an ISO date in YYYY-MM-DD form')
    .nullish(),
})

export const paginationSchema = z.object({
  limit: z
    .number()
    .int('Limit must be a whole number')
    .min(1, 'Limit must be at least 1')
    .max(MAX_PAGE_SIZE, `Limit cannot exceed ${MAX_PAGE_SIZE}`)
    .nullish(),
  offset: z
    .number()
    .int('Offset must be a whole number')
    .min(0, 'Offset cannot be negative')
    .nullish(),
})

export const updateChecklistItemSchema = z
  .object({
    profileId: z.string().trim().min(1, 'profileId is required'),
    programId: z.string().trim().min(1, 'programId is required'),
    requirementId: z.string().trim().min(1, 'requirementId is required'),
    status: checklistItemStatusSchema.nullish(),
    notes: z
      .string()
      .max(
        MAX_NOTES_LENGTH,
        `Notes must be ${MAX_NOTES_LENGTH} characters or fewer`,
      )
      .nullish(),
  })
  .refine((value) => value.status != null || value.notes != null, {
    message: 'Provide a status or notes to update',
  })

export const idSchema = z.string().trim().min(1, 'An id is required')

export type CreateProfileInput = z.infer<typeof createProfileSchema>
export type UpdateProfileInput = z.infer<typeof updateProfileSchema>
export type ProgramFilterInput = z.infer<typeof programFilterSchema>
export type PaginationInput = z.infer<typeof paginationSchema>
export type UpdateChecklistItemInput = z.infer<typeof updateChecklistItemSchema>
