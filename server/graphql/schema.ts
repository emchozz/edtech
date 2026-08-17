import { createSchema } from 'graphql-yoga'
import { typeDefs } from './typeDefs'
import { resolvers } from './resolvers'
import type { GraphQLContext } from './context'

/**
 * Built once and shared by the HTTP handler and the API tests, so the tests
 * exercise the same schema the server serves rather than a copy of it.
 */
export const schema = createSchema<GraphQLContext>({
  typeDefs,
  resolvers,
})
