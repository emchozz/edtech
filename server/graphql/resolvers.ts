import { GraphQLScalarType, Kind } from 'graphql'
import {
  createProfileSchema,
  idSchema,
  paginationSchema,
  programFilterSchema,
  updateChecklistItemSchema,
  updateProfileSchema,
} from '#shared/schemas'
import type { Program, StudentProfile } from '#shared/types'
import { toIsoDate } from '#shared/dates'
import {
  buildChecklistItems,
  buildTimeline,
  computeReadiness,
  selectNextMilestones,
} from '../domain/readiness'
import { DEFAULT_PAGE_SIZE } from '../repo/store'
import type { GraphQLContext } from './context'
import { notFound, validate } from './errors'

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/

/**
 * Dates cross the wire as YYYY-MM-DD strings. The scalar exists to make that a
 * contract rather than a convention, so a Date object or a timestamp is
 * rejected at the boundary instead of reaching the client as an ISO datetime.
 */
const DateScalar = new GraphQLScalarType<string, string>({
  name: 'Date',
  description: 'An ISO 8601 calendar date, YYYY-MM-DD, interpreted as UTC.',
  serialize(value) {
    if (typeof value !== 'string' || !ISO_DATE.test(value)) {
      throw new TypeError(`Date must serialise as YYYY-MM-DD, got ${String(value)}`)
    }

    return value
  },
  parseValue(value) {
    if (typeof value !== 'string' || !ISO_DATE.test(value)) {
      throw new TypeError(`Date must be a YYYY-MM-DD string, got ${String(value)}`)
    }

    return value
  },
  parseLiteral(node) {
    if (node.kind !== Kind.STRING || !ISO_DATE.test(node.value)) {
      throw new TypeError('Date must be a YYYY-MM-DD string')
    }

    return node.value
  },
})

function requireProfile(ctx: GraphQLContext, id: string): StudentProfile {
  const profile = ctx.store.getProfile(id)

  if (!profile) throw notFound(`No profile found with id "${id}"`)

  return profile
}

function requireProgram(ctx: GraphQLContext, id: string): Program {
  const program = ctx.store.getProgram(id)

  if (!program) throw notFound(`No programme found with id "${id}"`)

  return program
}

/**
 * The single read path for everything derived.
 *
 * Checklist, readiness, and timeline are all built here from the programme
 * definition plus whatever statuses the store happens to hold. Every query and
 * every mutation returns through this function, which is what keeps the score,
 * the missing list, and the checklist from ever disagreeing.
 */
function resolveChecklistView(
  ctx: GraphQLContext,
  profileId: string,
  program: Program,
) {
  const record = ctx.store.getChecklist(profileId, program.id)
  const items = buildChecklistItems(program, record?.states ?? {})
  const timeline = buildTimeline(program, items, toIsoDate(ctx.now()))
  const summary = computeReadiness(program, items)

  return {
    checklist: {
      // A profile that has not touched this programme yet still gets a readable
      // checklist, which is what makes "missing" and "not started" the same case.
      id: record?.id ?? `virtual:${profileId}:${program.id}`,
      profileId,
      programId: program.id,
      createdAt: record?.createdAt ?? null,
      items,
    },
    readiness: {
      profileId,
      programId: program.id,
      ...summary,
      nextMilestones: selectNextMilestones(timeline),
    },
    timeline,
  }
}

export const resolvers = {
  Date: DateScalar,

  Query: {
    programs(
      _parent: unknown,
      args: { filter?: unknown; pagination?: unknown },
      ctx: GraphQLContext,
    ) {
      const filter = validate(programFilterSchema, args.filter ?? {})
      const pagination = validate(paginationSchema, args.pagination ?? {})

      return ctx.store.listPrograms(
        filter,
        pagination.limit ?? DEFAULT_PAGE_SIZE,
        pagination.offset ?? 0,
      )
    },

    program(_parent: unknown, args: { id: string }, ctx: GraphQLContext) {
      // Browsing an id that does not exist is a normal outcome, not an error,
      // so this is the one lookup that returns null instead of throwing.
      return ctx.store.getProgram(validate(idSchema, args.id))
    },

    profile(_parent: unknown, args: { id: string }, ctx: GraphQLContext) {
      return ctx.store.getProfile(validate(idSchema, args.id))
    },

    checklist(
      _parent: unknown,
      args: { profileId: string; programId: string },
      ctx: GraphQLContext,
    ) {
      const profile = requireProfile(ctx, validate(idSchema, args.profileId))
      const program = requireProgram(ctx, validate(idSchema, args.programId))

      return resolveChecklistView(ctx, profile.id, program).checklist
    },

    readiness(
      _parent: unknown,
      args: { profileId: string; programId: string },
      ctx: GraphQLContext,
    ) {
      const profile = requireProfile(ctx, validate(idSchema, args.profileId))
      const program = requireProgram(ctx, validate(idSchema, args.programId))

      return resolveChecklistView(ctx, profile.id, program).readiness
    },

    timeline(
      _parent: unknown,
      args: { profileId: string; programId: string },
      ctx: GraphQLContext,
    ) {
      const profile = requireProfile(ctx, validate(idSchema, args.profileId))
      const program = requireProgram(ctx, validate(idSchema, args.programId))

      return resolveChecklistView(ctx, profile.id, program).timeline
    },
  },

  Mutation: {
    createProfile(
      _parent: unknown,
      args: { input: unknown },
      ctx: GraphQLContext,
    ) {
      return ctx.store.createProfile(validate(createProfileSchema, args.input))
    },

    updateProfile(
      _parent: unknown,
      args: { id: string; input: unknown },
      ctx: GraphQLContext,
    ) {
      const id = validate(idSchema, args.id)
      const input = validate(updateProfileSchema, args.input)
      const updated = ctx.store.updateProfile(id, input)

      if (!updated) throw notFound(`No profile found with id "${id}"`)

      return updated
    },

    createChecklist(
      _parent: unknown,
      args: { profileId: string; programId: string },
      ctx: GraphQLContext,
    ) {
      const profile = requireProfile(ctx, validate(idSchema, args.profileId))
      const program = requireProgram(ctx, validate(idSchema, args.programId))

      // ensureChecklist is idempotent, so re-selecting a programme the student
      // has already started never discards their progress.
      ctx.store.ensureChecklist(profile.id, program.id)

      return resolveChecklistView(ctx, profile.id, program)
    },

    updateChecklistItem(
      _parent: unknown,
      args: { input: unknown },
      ctx: GraphQLContext,
    ) {
      const input = validate(updateChecklistItemSchema, args.input)
      const profile = requireProfile(ctx, input.profileId)
      const program = requireProgram(ctx, input.programId)

      const requirement = program.requirements.find(
        (candidate) => candidate.id === input.requirementId,
      )

      if (!requirement) {
        throw notFound(
          `Requirement "${input.requirementId}" does not belong to programme "${program.id}"`,
        )
      }

      ctx.store.setChecklistItemState(profile.id, program.id, requirement.id, {
        status: input.status ?? undefined,
        notes: input.notes === undefined ? undefined : input.notes,
      })

      return resolveChecklistView(ctx, profile.id, program)
    },
  },
}
