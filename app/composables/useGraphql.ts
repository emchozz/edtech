/**
 * Minimal GraphQL client.
 *
 * There is no generated client and no Apollo. Every operation is a plain POST,
 * and errors are normalised into one shape the forms can read directly.
 *
 * Codegen was skipped deliberately: at this schema size the generated types
 * would be close to the hand-written ones. The cost is that client-side types
 * are asserted rather than proven, which the README states plainly.
 */

export interface GraphqlIssue {
  path: string
  message: string
}

export class GraphqlRequestError extends Error {
  readonly code: string
  readonly issues: GraphqlIssue[]

  constructor(message: string, code: string, issues: GraphqlIssue[] = []) {
    super(message)
    this.name = 'GraphqlRequestError'
    this.code = code
    this.issues = issues
  }

  /** The message for a given form field, if the server reported one. */
  issueFor(path: string): string | undefined {
    return this.issues.find((issue) => issue.path === path)?.message
  }
}

interface GraphqlResponse<T> {
  data?: T
  errors?: Array<{
    message: string
    extensions?: { code?: string; issues?: GraphqlIssue[] }
  }>
}

export async function graphqlRequest<T>(
  query: string,
  variables?: Record<string, unknown>,
): Promise<T> {
  const response = await $fetch<GraphqlResponse<T>>('/api/graphql', {
    method: 'POST',
    body: { query, variables },
  })

  const error = response.errors?.[0]

  if (error) {
    throw new GraphqlRequestError(
      error.message,
      error.extensions?.code ?? 'UNKNOWN',
      error.extensions?.issues ?? [],
    )
  }

  return response.data as T
}
