import type { Store } from '../repo/store'

/**
 * Everything a resolver is allowed to reach for.
 *
 * The clock is part of the context rather than called directly, so tests can
 * freeze time and the domain layer stays free of ambient state.
 */
export interface GraphQLContext {
  store: Store
  now: () => Date
}
