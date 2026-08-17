/**
 * A single error shape for the whole API.
 *
 * Every failure comes back as a GraphQLError carrying extensions.code, and
 * validation failures additionally carry extensions.issues, a flat list of
 * { path, message } that the UI renders straight against form fields.
 */

// Imported from graphql-yoga rather than graphql so the error is created in the
// same module instance Yoga checks against. A GraphQLError from a second copy of
// the package would be treated as unexpected and masked, losing the extensions.
import { createGraphQLError } from 'graphql-yoga'
import type { GraphQLError } from 'graphql'
import type { ZodType } from 'zod'

export type ErrorCode = 'BAD_USER_INPUT' | 'NOT_FOUND'

export interface FieldIssue {
  path: string
  message: string
}

export function badUserInput(
  issues: FieldIssue[],
  message = 'Validation failed',
): GraphQLError {
  return createGraphQLError(message, {
    extensions: { code: 'BAD_USER_INPUT' satisfies ErrorCode, issues },
  })
}

export function notFound(message: string): GraphQLError {
  return createGraphQLError(message, {
    extensions: { code: 'NOT_FOUND' satisfies ErrorCode },
  })
}

/**
 * Validates an input at the resolver boundary and throws the shared error shape.
 *
 * Every resolver runs its arguments through this, so no unvalidated value ever
 * reaches the store or the domain layer.
 */
export function validate<T>(schema: ZodType<T>, value: unknown): T {
  const result = schema.safeParse(value)

  if (!result.success) {
    throw badUserInput(
      result.error.issues.map((issue) => ({
        // Whole-object rules (Zod refinements) carry an empty path. They are
        // reported against a reserved key so the UI can show them at form level.
        path: issue.path.length > 0 ? issue.path.join('.') : '_form',
        message: issue.message,
      })),
    )
  }

  return result.data
}
