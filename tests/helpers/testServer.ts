import { graphql, type ExecutionResult } from 'graphql'
import { schema } from '../../server/graphql/schema'
import { createStore } from '../../server/repo/store'
import type { GraphQLContext } from '../../server/graphql/context'

/**
 * Executes operations straight against the schema, with a fresh store and a
 * frozen clock per test.
 *
 * This exercises the schema, the resolvers, and the validation layer without
 * standing up HTTP. The transport itself is covered by the Playwright run, and
 * that split is called out in the README rather than left implied.
 */
export function createTestServer(now = '2026-11-20T09:00:00.000Z') {
  let counter = 0

  const store = createStore({
    clock: () => new Date(now),
    idFactory: (prefix: string) => `${prefix}-test-${++counter}`,
  })

  const context: GraphQLContext = {
    store,
    now: () => new Date(now),
  }

  async function execute<T = Record<string, unknown>>(
    source: string,
    variableValues?: Record<string, unknown>,
  ): Promise<ExecutionResult<T>> {
    return (await graphql({
      schema,
      source,
      contextValue: context,
      variableValues,
    })) as ExecutionResult<T>
  }

  /** Executes and fails loudly if the operation returned any error. */
  async function expectData<T = Record<string, any>>(
    source: string,
    variableValues?: Record<string, unknown>,
  ): Promise<T> {
    const result = await execute<T>(source, variableValues)

    if (result.errors?.length) {
      throw new Error(
        `Unexpected GraphQL errors: ${JSON.stringify(result.errors, null, 2)}`,
      )
    }

    return result.data as T
  }

  return { store, context, execute, expectData }
}
