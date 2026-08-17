/**
 * The single HTTP entry point for the API.
 *
 * Everything above this file is transport-free: the schema, the resolvers, and
 * the domain all run without knowing they are behind HTTP, which is what lets
 * the API tests execute operations directly against the schema.
 */

import { createYoga } from 'graphql-yoga'
import { toWebRequest } from 'h3'
import { schema } from '../graphql/schema'
import { createStore } from '../repo/store'

/**
 * One store for the lifetime of the server process.
 *
 * This is the deliberate limitation of the build: restarting the server clears
 * every profile and checklist. Programmes are seed data and always come back.
 */
const store = createStore()

const yoga = createYoga({
  schema,
  graphqlEndpoint: '/api/graphql',
  // GraphiQL is left on so the API can be explored without a separate client.
  graphiql: {
    title: 'Admissions Readiness API',
  },
  landingPage: false,
  context: () => ({
    store,
    now: () => new Date(),
  }),
})

/**
 * Yoga returns a ponyfilled web Response, which the h3 version Nitro ships
 * cannot serialise on its own. Status, headers, and body are copied across
 * explicitly rather than returned as an object h3 would try to stringify.
 */
export default defineEventHandler(async (event) => {
  // The second argument is Yoga's server context. Nothing in the resolvers needs
  // the h3 event, since the store and the clock are supplied by the context
  // factory above, so an empty object is passed rather than leaking transport
  // objects into the resolver layer.
  const response = await yoga.handleRequest(toWebRequest(event), {})

  setResponseStatus(event, response.status, response.statusText)

  for (const [key, value] of response.headers.entries()) {
    setResponseHeader(event, key, value)
  }

  return await response.text()
})
