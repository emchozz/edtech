<script setup lang="ts">
import type { Program } from '#shared/types'
import { computeDueDate } from '#shared/dates'
import {
  DEGREE_LABELS,
  EVIDENCE_LABELS,
  REQUIREMENT_TYPE_LABELS,
  REQUIREMENT_TYPE_ORDER,
  formatDate,
} from '../../utils/format'

const PROGRAM = /* GraphQL */ `
  query Program($id: ID!) {
    program(id: $id) {
      id
      name
      institution
      country
      degreeType
      applicationDeadline
      targetTerm
      requirements {
        id
        type
        title
        description
        dueOffsetDays
        required
        evidenceType
      }
    }
  }
`

const CREATE_CHECKLIST = /* GraphQL */ `
  mutation CreateChecklist($profileId: ID!, $programId: ID!) {
    createChecklist(profileId: $profileId, programId: $programId) {
      checklist {
        id
      }
    }
  }
`

const route = useRoute()
const router = useRouter()
const { profileId, clearProfileId } = useCurrentProfileId()
const hydrated = useHydrated()

const { data } = await useAsyncData(`programme-${route.params.id}`, () =>
  graphqlRequest<{ program: Program | null }>(PROGRAM, {
    id: String(route.params.id),
  }),
)

const program = computed(() => data.value?.program ?? null)

const grouped = computed(() => {
  if (!program.value) return []

  return REQUIREMENT_TYPE_ORDER.map((type) => ({
    type,
    label: REQUIREMENT_TYPE_LABELS[type],
    requirements: program.value!.requirements.filter((r) => r.type === type),
  })).filter((group) => group.requirements.length > 0)
})

const starting = ref(false)
const startError = ref<string | null>(null)

async function startChecklist() {
  if (!program.value) return

  // Without a profile there is nothing to attach a checklist to, so send the
  // student to intake first rather than failing the mutation.
  if (!profileId.value) {
    await router.push('/')
    return
  }

  starting.value = true
  startError.value = null

  try {
    await graphqlRequest(CREATE_CHECKLIST, {
      profileId: profileId.value,
      programId: program.value.id,
    })
    await router.push(`/dashboard/${profileId.value}/${program.value.id}`)
  } catch (error) {
    // A profile id left over from before a server restart no longer resolves.
    // Clearing it and returning to intake is a recovery the student can act on,
    // unlike the raw "No profile found with id" message.
    if (error instanceof GraphqlRequestError && error.code === 'NOT_FOUND') {
      clearProfileId()
      await router.push('/')
      return
    }

    startError.value =
      error instanceof Error
        ? error.message
        : 'The checklist could not be created.'
  } finally {
    starting.value = false
  }
}
</script>

<template>
  <div v-if="!program">
    <h1 class="text-2xl font-semibold tracking-tight">Programme not found</h1>
    <p class="mt-2 text-ink-600">
      That programme does not exist, or the id in the address is wrong.
    </p>
    <NuxtLink
      to="/programmes"
      class="mt-6 inline-block rounded-lg bg-brand-600 px-4 py-2.5 font-medium text-white hover:bg-brand-700"
    >
      Back to the catalogue
    </NuxtLink>
  </div>

  <div v-else>
    <NuxtLink
      to="/programmes"
      class="text-sm font-medium text-brand-700 hover:underline"
    >
      Back to the catalogue
    </NuxtLink>

    <div
      class="mt-4 flex flex-wrap items-start justify-between gap-6 rounded-xl border border-ink-200 bg-white p-6"
    >
      <div>
        <h1 class="text-2xl font-semibold tracking-tight">
          {{ program.name }}
        </h1>
        <p class="mt-1 text-ink-600">
          {{ program.institution }}, {{ program.country }}
        </p>

        <dl class="mt-5 grid grid-cols-2 gap-5 text-sm sm:grid-cols-4">
          <div>
            <dt class="text-ink-400">Degree</dt>
            <dd class="font-medium">{{ DEGREE_LABELS[program.degreeType] }}</dd>
          </div>
          <div>
            <dt class="text-ink-400">Deadline</dt>
            <dd class="font-medium">
              {{ formatDate(program.applicationDeadline) }}
            </dd>
          </div>
          <div>
            <dt class="text-ink-400">Entry term</dt>
            <dd class="font-medium">{{ program.targetTerm }}</dd>
          </div>
          <div>
            <dt class="text-ink-400">Required items</dt>
            <dd class="font-medium">
              {{ program.requirements.filter((r) => r.required).length }}
              of {{ program.requirements.length }}
            </dd>
          </div>
        </dl>
      </div>

      <div class="w-full sm:w-auto">
        <button
          type="button"
          data-testid="start-checklist"
          class="w-full rounded-lg bg-brand-600 px-4 py-2.5 font-medium text-white hover:bg-brand-700 disabled:opacity-60"
          :disabled="starting || !hydrated"
          @click="startChecklist"
        >
          {{ starting ? 'Preparing...' : 'Generate my checklist' }}
        </button>
        <p v-if="!profileId" class="mt-2 max-w-48 text-sm text-ink-400">
          You will be asked to create a profile first.
        </p>
        <p
          v-if="startError"
          role="alert"
          class="mt-2 max-w-48 text-sm font-medium text-rose-700"
        >
          {{ startError }}
        </p>
      </div>
    </div>

    <h2 class="mt-10 text-lg font-semibold">Requirements</h2>
    <p class="mt-1 text-sm text-ink-600">
      Each item is due a set number of days before the application deadline.
    </p>

    <div class="mt-4 grid gap-5">
      <section
        v-for="group in grouped"
        :key="group.type"
        class="rounded-xl border border-ink-200 bg-white"
      >
        <h3 class="border-b border-ink-200 px-5 py-3 font-medium">
          {{ group.label }}
        </h3>
        <ul class="divide-y divide-ink-100">
          <li
            v-for="requirement in group.requirements"
            :key="requirement.id"
            class="flex flex-wrap items-baseline justify-between gap-3 px-5 py-4"
          >
            <div class="max-w-prose">
              <p class="font-medium">
                {{ requirement.title }}
                <span
                  v-if="!requirement.required"
                  class="ml-1 rounded-full bg-ink-100 px-2 py-0.5 text-xs font-medium text-ink-600"
                >
                  Optional
                </span>
              </p>
              <p class="mt-1 text-sm text-ink-600">
                {{ requirement.description }}
              </p>
              <p class="mt-1 text-xs text-ink-400">
                {{ EVIDENCE_LABELS[requirement.evidenceType] }}
              </p>
            </div>
            <p class="text-sm text-ink-600">
              Due
              {{
                formatDate(
                  computeDueDate(
                    program.applicationDeadline,
                    requirement.dueOffsetDays,
                  ),
                )
              }}
            </p>
          </li>
        </ul>
      </section>
    </div>
  </div>
</template>
