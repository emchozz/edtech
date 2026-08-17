<script setup lang="ts">
import type { ProgramPage } from '#shared/types'
import { DEGREE_LABELS, formatDate } from '../../utils/format'

const PROGRAMS = /* GraphQL */ `
  query Programs($filter: ProgramFilter, $pagination: PaginationInput) {
    programs(filter: $filter, pagination: $pagination) {
      items {
        id
        name
        institution
        country
        degreeType
        applicationDeadline
        targetTerm
        requirements {
          id
          required
        }
      }
      total
      limit
      offset
      hasMore
    }
  }
`

const PAGE_SIZE = 4

const route = useRoute()
const router = useRouter()
const hydrated = useHydrated()

// Filter state lives in the query string, so a filtered catalogue can be shared
// or reloaded and still render the same page on the server.
const search = ref(String(route.query.search ?? ''))
const degreeType = ref(String(route.query.degreeType ?? ''))
const offset = computed(() => Number(route.query.offset ?? 0))

const { data, pending, error } = await useAsyncData(
  'programmes',
  () =>
    graphqlRequest<{ programs: ProgramPage }>(PROGRAMS, {
      filter: {
        search: route.query.search ? String(route.query.search) : null,
        degreeType: route.query.degreeType
          ? String(route.query.degreeType)
          : null,
      },
      pagination: { limit: PAGE_SIZE, offset: Number(route.query.offset ?? 0) },
    }),
  { watch: [() => route.query] },
)

function applyFilters() {
  router.push({
    query: {
      ...(search.value ? { search: search.value } : {}),
      ...(degreeType.value ? { degreeType: degreeType.value } : {}),
    },
  })
}

function clearFilters() {
  search.value = ''
  degreeType.value = ''
  router.push({ query: {} })
}

function goToPage(nextOffset: number) {
  router.push({ query: { ...route.query, offset: String(nextOffset) } })
}

const page = computed(() => data.value?.programs)

const inputClass =
  'w-full rounded-lg border border-ink-200 bg-white px-3 py-2 shadow-sm focus:border-brand-500 focus:ring-2 focus:ring-brand-100'
</script>

<template>
  <div>
    <h1 class="text-2xl font-semibold tracking-tight">Programme catalogue</h1>
    <p class="mt-2 max-w-prose text-ink-600">
      Programmes are listed by the soonest application deadline.
    </p>

    <form
      class="mt-6 grid gap-3 rounded-xl border border-ink-200 bg-white p-4 sm:grid-cols-[minmax(0,1fr)_12rem_auto_auto]"
      @submit.prevent="applyFilters"
    >
      <div>
        <label for="search" class="sr-only">Search programmes</label>
        <input
          id="search"
          v-model="search"
          data-testid="search"
          type="search"
          placeholder="Search by programme, institution, or country"
          :class="inputClass"
        />
      </div>

      <div>
        <label for="degreeType" class="sr-only">Degree type</label>
        <select
          id="degreeType"
          v-model="degreeType"
          data-testid="degreeType"
          :class="inputClass"
        >
          <option value="">All degree types</option>
          <option v-for="(label, value) in DEGREE_LABELS" :key="value" :value="value">
            {{ label }}
          </option>
        </select>
      </div>

      <button
        type="submit"
        class="rounded-lg bg-brand-600 px-4 py-2 font-medium text-white hover:bg-brand-700 disabled:opacity-60"
        :disabled="!hydrated"
      >
        Filter
      </button>

      <button
        type="button"
        class="rounded-lg border border-ink-200 px-4 py-2 font-medium hover:bg-ink-100 disabled:opacity-60"
        :disabled="!hydrated"
        @click="clearFilters"
      >
        Clear
      </button>
    </form>

    <p
      v-if="error"
      role="alert"
      class="mt-6 rounded-lg bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800 ring-1 ring-rose-200"
    >
      The catalogue could not be loaded. {{ error.message }}
    </p>

    <p v-else-if="pending" class="mt-6 text-ink-600">Loading programmes...</p>

    <template v-else-if="page">
      <p class="mt-6 text-sm text-ink-600" data-testid="result-count">
        {{ page.total }}
        {{ page.total === 1 ? 'programme' : 'programmes' }} found
      </p>

      <p
        v-if="page.items.length === 0"
        class="mt-4 rounded-xl border border-dashed border-ink-200 bg-white p-8 text-center text-ink-600"
      >
        No programmes match those filters. Try widening your search.
      </p>

      <ul v-else class="mt-4 grid gap-4 sm:grid-cols-2">
        <li
          v-for="program in page.items"
          :key="program.id"
          class="flex flex-col rounded-xl border border-ink-200 bg-white p-5"
        >
          <div class="flex items-start justify-between gap-3">
            <div>
              <h2 class="font-semibold">
                <NuxtLink
                  :to="`/programmes/${program.id}`"
                  class="hover:underline"
                  :data-testid="`programme-${program.id}`"
                >
                  {{ program.name }}
                </NuxtLink>
              </h2>
              <p class="mt-1 text-sm text-ink-600">
                {{ program.institution }}, {{ program.country }}
              </p>
            </div>
            <span
              class="shrink-0 rounded-full bg-brand-50 px-2.5 py-1 text-xs font-medium text-brand-700 ring-1 ring-brand-100"
            >
              {{ DEGREE_LABELS[program.degreeType] }}
            </span>
          </div>

          <dl class="mt-4 grid grid-cols-2 gap-3 text-sm">
            <div>
              <dt class="text-ink-400">Deadline</dt>
              <dd class="font-medium">
                {{ formatDate(program.applicationDeadline) }}
              </dd>
            </div>
            <div>
              <dt class="text-ink-400">Required items</dt>
              <dd class="font-medium">
                {{ program.requirements.filter((r) => r.required).length }}
              </dd>
            </div>
          </dl>

          <NuxtLink
            :to="`/programmes/${program.id}`"
            class="mt-5 rounded-lg border border-ink-200 px-3 py-2 text-center text-sm font-medium hover:bg-ink-100"
          >
            View requirements
          </NuxtLink>
        </li>
      </ul>

      <nav
        v-if="page.total > PAGE_SIZE"
        class="mt-6 flex items-center gap-3"
        aria-label="Pagination"
      >
        <button
          type="button"
          class="rounded-lg border border-ink-200 px-3 py-2 text-sm font-medium hover:bg-ink-100 disabled:opacity-40"
          :disabled="offset === 0"
          @click="goToPage(Math.max(0, offset - PAGE_SIZE))"
        >
          Previous
        </button>
        <span class="text-sm text-ink-600">
          Showing {{ page.offset + 1 }} to
          {{ page.offset + page.items.length }} of {{ page.total }}
        </span>
        <button
          type="button"
          class="rounded-lg border border-ink-200 px-3 py-2 text-sm font-medium hover:bg-ink-100 disabled:opacity-40"
          :disabled="!page.hasMore"
          @click="goToPage(offset + PAGE_SIZE)"
        >
          Next
        </button>
      </nav>
    </template>
  </div>
</template>
