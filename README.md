# Admissions Readiness Dashboard

A student creates a profile, picks a target programme, and gets a checklist with
due dates worked back from that programme's deadline. Ticking items off updates
the readiness score, the missing list, and the timeline immediately.

Built as a timeboxed engineering exercise. The whole thing is one Nuxt 4
application: the Nitro server layer is the API, the `app/` directory is the UI.

- **Stack**: Nuxt 4, Nitro, GraphQL (graphql-yoga), Zod, Tailwind CSS 4
- **Tests**: Vitest for the domain and the API, Playwright for the UI
- **Data**: seeded JSON programmes, in-memory profiles and checklists

## Running it

Requires **Node 22.22.1 or newer** and **pnpm 11** (Corepack will fetch the
pinned version automatically).

```bash
pnpm install
pnpm dev
```

Then open <http://localhost:3000>.

The API is at `/api/graphql`, with GraphiQL served at the same address in a
browser, so the schema can be explored without a separate client.

### Commands

| Command | What it does |
| --- | --- |
| `pnpm dev` | Development server, UI and API together |
| `pnpm build` | Production build |
| `pnpm preview` | Serve the production build |
| `pnpm test` | Domain and API tests (Vitest), 72 tests |
| `pnpm test:watch` | The same in watch mode |
| `pnpm test:e2e:install` | One-off: download the Playwright browser |
| `pnpm test:e2e` | UI tests (Playwright), 5 tests, starts its own server |
| `pnpm typecheck` | `vue-tsc` across the app, the server, and the shared code |

Run `pnpm test:e2e:install` once before the first `pnpm test:e2e`.

## How it is put together

```
shared/          types, Zod schemas, and date helpers used by BOTH sides
server/domain/   pure readiness logic: no store, no HTTP, no clock
server/repo/     in-memory store behind a factory
server/graphql/  schema, resolvers, error shape
server/api/      the single HTTP entry point
app/             pages, components, composables
tests/           unit, api, e2e
```

The layering is the point. `server/domain/readiness.ts` takes a programme and a
set of statuses and returns checklist items, a score, a missing list, and a
timeline. It imports nothing from GraphQL, Nitro, or the store, and it never
reads the clock: `now` is an argument. That is what makes it worth testing
properly, and it is where most of the test suite is aimed.

### The one decision that matters

**Nothing derived is ever stored.** The store holds only status, notes, and a
timestamp per requirement. Due dates, the readiness score, the missing list, and
the timeline are all recomputed on every read from:

```
programme definition + stored per-requirement status + now
```

The suggested data model in the brief lists `dueDate` on `ChecklistItem` and
`TimelineEvent` as a stored entity, which invites writing those values down at
generation time. Doing that is how the score and the checklist drift apart: the
brief then asks, in four separate acceptance criteria, for them never to drift
apart. Deriving instead makes that class of bug unreachable rather than merely
tested for.

Both mutations return the checklist, the readiness, and the timeline together,
recomputed server-side, so the UI replaces the whole view in one round trip and
never recalculates anything itself.

### Dates

Every date is an ISO calendar date (`YYYY-MM-DD`) interpreted as UTC midnight.
`dueDate` is `applicationDeadline` **minus** `dueOffsetDays`, so a larger offset
means an earlier due date.

Local time is never used. On a machine west of UTC, doing this arithmetic in
local time shifts every due date back by a day, which a reviewer in another
timezone would see and the author would not.

## The API

Single endpoint, `POST /api/graphql`.

| Operation | Purpose |
| --- | --- |
| `programs(filter, pagination)` | Catalogue, filterable by search, degree type, country, deadline |
| `program(id)` | One programme with its requirements |
| `profile(id)` | One profile |
| `checklist(profileId, programId)` | Resolved checklist items |
| `readiness(profileId, programId)` | Score, missing requirements, next milestones |
| `timeline(profileId, programId)` | Every milestone, chronological |
| `createProfile(input)` | Intake |
| `updateProfile(id, input)` | Partial update |
| `createChecklist(profileId, programId)` | Generate a checklist. Idempotent |
| `updateChecklistItem(input)` | Set status and/or notes |

Every input is validated with Zod at the resolver boundary. Failures come back
in one consistent shape:

```json
{
  "message": "Validation failed",
  "extensions": {
    "code": "BAD_USER_INPUT",
    "issues": [{ "path": "email", "message": "Enter a valid email address" }]
  }
}
```

`extensions.code` is `BAD_USER_INPUT` or `NOT_FOUND`. The `issues` array is keyed
by field path, and the intake form renders those messages directly against its
inputs. The same schemas run in the browser for immediate feedback; the server
validates again regardless, because a client-side check is a convenience and not
a control.

## Assumptions and ambiguities

The brief leaves several things open. These were decided rather than guessed at
silently.

1. **Checklist grouping.** The UI is asked for a checklist "grouped by category",
   but no category field exists. `Requirement.type` (`ACADEMIC`, `TESTING`,
   `ESSAY`, `RECOMMENDATION`, `ADMIN`) is treated as the category.

2. **`updateChecklistItem` needs a programme id.** The suggested signature is
   `(profileId, requirementId, status, notes)`. A requirement id is only unique
   within a programme, and a profile can track more than one programme, so that
   pair does not identify a single row. `programId` was added.

3. **Optional requirements and the score.** The score counts required
   requirements only, as specified. The missing list includes optional ones as
   well, each carrying its `required` flag, so the dashboard can lead with what
   actually blocks an application without a second query.

4. **A programme with no required requirements** scores 1, not 0 and not a
   division by zero: nothing is outstanding, so it is fully ready.

5. **The score is rounded to four decimal places** at the API boundary, so
   clients get a stable value rather than a recurring float.

6. **"No checklist item" and "not complete" are the same state.** A requirement
   with nothing stored resolves as `NOT_STARTED`. As a result `readiness` works
   before any checklist has been created, and `createChecklist` is a convenience
   rather than a precondition.

7. **`createChecklist` is idempotent.** Re-selecting a programme returns the
   existing checklist untouched. Wiping progress on revisit would contradict the
   persistence step in the brief.

8. **Overdue items stay in `nextMilestones`.** They are still outstanding, and
   hiding them is the exact failure a readiness dashboard exists to prevent.

9. **`evidenceType` drives no logic.** The brief includes the field but nothing
   in the rules uses it. It is surfaced as a hint on each item ("Upload a
   document", "Send a score report"). No upload is implemented.

10. **No authentication.** The profile id from intake is kept in `localStorage`
    and used to build dashboard links. Routes carry the profile id in the URL, so
    every page still renders on the server. Anyone with a link can view that
    dashboard.

## Testing

77 tests in total.

- **`tests/unit`** (34): the readiness domain and the date arithmetic. Scoring,
  rounding, the required versus optional split, missing-list ordering, timeline
  ordering and status thresholds, year and leap-day boundaries, timezone
  stability, and rejection of malformed input.
- **`tests/api`** (38): every query and mutation executed against the real
  schema, with a fresh store and a frozen clock per test. Covers filtering,
  pagination, validation failures, both error codes, idempotency, and the
  score staying in step with status changes in both directions.
- **`tests/e2e`** (5): the full flow through a browser, plus persistence across a
  reload, two validation paths, and recovery from a profile id left behind by an
  earlier server run.

The API tests execute operations directly against the schema rather than over
HTTP. That is deliberate: it keeps them fast and removes a server from the loop.
The transport itself is therefore only exercised by the Playwright run, which is
a real gap in coverage rather than an oversight, and it is the first thing worth
closing.

The domain layer was written test-first. The API layer was too. The UI was not.

## Known limitations

These are honest gaps, not oversights.

- **Data is in memory.** Restarting the server clears every profile and
  checklist. Programmes are seed data and always return. Every page recovers
  from a profile id the server no longer knows: intake drops it and starts a
  fresh profile without losing what has been typed, the programme page returns
  to intake, and the dashboard offers to create a new profile.
- **No authentication or authorisation.** Any profile id in the URL is
  accepted.
- **Client-side GraphQL types are hand-written**, not generated. A schema change
  will not break the build; it will surface at runtime or in the end-to-end run.
- **No query cost controls.** Depth and complexity limits would be mandatory
  before exposing this publicly.
- **The store is not concurrency-safe.** A single-process Map is fine here and
  would not survive more than one server instance.
- **Accessibility has had a pass, not an audit.** Labels, roles, focus styles,
  and live regions are in place; no screen reader testing was done.
- **No CI configuration.** The commands exist and pass locally; nothing runs
  them automatically.

## What I would do next

In rough priority order:

1. **Persistence.** SQLite with Drizzle, and migrations. The store is already
   behind a factory with a narrow interface, so this is a repository swap and not
   a rewrite.
2. **Close the transport gap in the tests.** Run the API suite a second time
   through HTTP against a built server, so the handler is covered by more than
   the browser tests.
3. **GraphQL codegen**, to make the client types provable rather than asserted.
4. **Multiple programmes per profile.** The store already keys checklists by
   profile and programme, and `listChecklistsForProfile` exists unused, so the
   comparison view is mostly a UI job.
5. **Optimistic UI on the checklist toggle.** Currently every tick waits for the
   server round trip. It is honest but it is not instant on a slow connection.
6. **Reminders**, driven by the same milestone status the timeline already
   computes.

## Architectural journal

`DECISIONS.txt` records each decision as it was taken: the options considered,
the reasoning, the cost, and the condition that would reverse it. It is more
detailed than this README and is the better read for the "why".
