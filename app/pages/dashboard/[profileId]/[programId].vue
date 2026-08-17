<script setup lang="ts">
import type {
  Checklist,
  ChecklistItemStatus,
  Program,
  Readiness,
  RequirementType,
  TimelineEvent,
} from '#shared/types'
import {
  EVIDENCE_LABELS,
  REQUIREMENT_TYPE_LABELS,
  REQUIREMENT_TYPE_ORDER,
  STATUS_LABELS,
  formatDate,
} from '../../../utils/format'

/**
 * The dashboard.
 *
 * Everything on this page comes from one query, and every mutation returns the
 * same three blocks (checklist, readiness, timeline) recomputed on the server.
 * That is what keeps the score, the missing list, and the checklist from ever
 * disagreeing: there is no client-side recalculation to drift out of step.
 */

const DASHBOARD = /* GraphQL */ `
  query Dashboard($profileId: ID!, $programId: ID!) {
    program(id: $programId) {
      id
      name
      institution
      applicationDeadline
    }
    checklist(profileId: $profileId, programId: $programId) {
      id
      items {
        id
        requirementId
        status
        dueDate
        notes
        requirement {
          id
          type
          title
          description
          required
          evidenceType
        }
      }
    }
    readiness(profileId: $profileId, programId: $programId) {
      readinessScore
      completedRequired
      totalRequired
      missingRequirements {
        requirementId
        title
        type
        required
        dueDate
      }
      nextMilestones {
        id
        title
        date
        status
        relatedRequirementId
      }
    }
    timeline(profileId: $profileId, programId: $programId) {
      id
      title
      date
      status
      relatedRequirementId
    }
  }
`

const UPDATE_ITEM = /* GraphQL */ `
  mutation UpdateChecklistItem($input: UpdateChecklistItemInput!) {
    updateChecklistItem(input: $input) {
      checklist {
        id
        items {
          id
          requirementId
          status
          dueDate
          notes
          requirement {
            id
            type
            title
            description
            required
            evidenceType
          }
        }
      }
      readiness {
        readinessScore
        completedRequired
        totalRequired
        missingRequirements {
          requirementId
          title
          type
          required
          dueDate
        }
        nextMilestones {
          id
          title
          date
          status
          relatedRequirementId
        }
      }
      timeline {
        id
        title
        date
        status
        relatedRequirementId
      }
    }
  }
`

interface DashboardData {
  program: Pick<
    Program,
    'id' | 'name' | 'institution' | 'applicationDeadline'
  > | null
  checklist: Checklist
  readiness: Readiness
  timeline: TimelineEvent[]
}

const route = useRoute()
const hydrated = useHydrated()
const profileId = computed(() => String(route.params.profileId))
const programId = computed(() => String(route.params.programId))

const { data, error } = await useAsyncData(
  `dashboard-${route.params.profileId}-${route.params.programId}`,
  () =>
    graphqlRequest<DashboardData>(DASHBOARD, {
      profileId: profileId.value,
      programId: programId.value,
    }),
)

// Local copies so a mutation response can replace them without a refetch.
const checklist = ref<Checklist | null>(data.value?.checklist ?? null)
const readiness = ref<Readiness | null>(data.value?.readiness ?? null)
const timeline = ref<TimelineEvent[]>(data.value?.timeline ?? [])

watch(data, (value) => {
  checklist.value = value?.checklist ?? null
  readiness.value = value?.readiness ?? null
  timeline.value = value?.timeline ?? []
})

const program = computed(() => data.value?.program ?? null)
const savingIds = ref<Set<string>>(new Set())
const mutationError = ref<string | null>(null)
/**
 * Set when the server no longer recognises this profile.
 *
 * The store is in memory, so a server restart takes every profile with it while
 * the dashboard is still open in the browser. The raw "No profile found with id"
 * message is accurate and useless, so a NOT_FOUND from a mutation is turned into
 * the same recovery route the initial load already offers.
 */
const sessionLost = ref(false)
const openNotes = ref<Set<string>>(new Set())
const noteDrafts = reactive<Record<string, string>>({})

const groupedItems = computed(() => {
  const items = checklist.value?.items ?? []

  return REQUIREMENT_TYPE_ORDER.map((type: RequirementType) => ({
    type,
    label: REQUIREMENT_TYPE_LABELS[type],
    items: items.filter((item) => item.requirement.type === type),
  })).filter((group) => group.items.length > 0)
})

const requiredMissing = computed(
  () => readiness.value?.missingRequirements.filter((m) => m.required) ?? [],
)

const optionalMissing = computed(
  () => readiness.value?.missingRequirements.filter((m) => !m.required) ?? [],
)

async function applyUpdate(
  requirementId: string,
  patch: { status?: ChecklistItemStatus; notes?: string },
) {
  savingIds.value = new Set(savingIds.value).add(requirementId)
  mutationError.value = null

  try {
    const result = await graphqlRequest<{
      updateChecklistItem: {
        checklist: Checklist
        readiness: Readiness
        timeline: TimelineEvent[]
      }
    }>(UPDATE_ITEM, {
      input: { profileId: profileId.value, programId: programId.value, requirementId, ...patch },
    })

    // The server is the only thing that computes readiness, so the whole view
    // is replaced with what it returned rather than patched locally.
    checklist.value = result.updateChecklistItem.checklist
    readiness.value = result.updateChecklistItem.readiness
    timeline.value = result.updateChecklistItem.timeline
  } catch (caught) {
    if (caught instanceof GraphqlRequestError && caught.code === 'NOT_FOUND') {
      sessionLost.value = true
    } else {
      mutationError.value =
        caught instanceof Error
          ? caught.message
          : 'That change could not be saved.'
    }
  } finally {
    const next = new Set(savingIds.value)
    next.delete(requirementId)
    savingIds.value = next
  }
}

function toggleComplete(requirementId: string, isComplete: boolean) {
  return applyUpdate(requirementId, {
    status: isComplete ? 'COMPLETE' : 'NOT_STARTED',
  })
}

function setStatus(requirementId: string, status: ChecklistItemStatus) {
  return applyUpdate(requirementId, { status })
}

function toggleNotes(requirementId: string, current: string | null) {
  const next = new Set(openNotes.value)

  if (next.has(requirementId)) {
    next.delete(requirementId)
  } else {
    next.add(requirementId)
    noteDrafts[requirementId] = current ?? ''
  }

  openNotes.value = next
}

async function saveNotes(requirementId: string) {
  await applyUpdate(requirementId, { notes: noteDrafts[requirementId] ?? '' })

  const next = new Set(openNotes.value)
  next.delete(requirementId)
  openNotes.value = next
}

useHead({
  title: () =>
    program.value
      ? `${program.value.name} readiness`
      : 'Readiness dashboard',
})
</script>

<template>
  <div v-if="error">
    <h1 class="text-2xl font-semibold tracking-tight">
      This dashboard is unavailable
    </h1>
    <p class="mt-2 max-w-prose text-ink-600">
      {{ error.message }}
    </p>
    <p class="mt-2 max-w-prose text-sm text-ink-400">
      Profiles are held in memory, so a profile created before the last server
      restart no longer exists. Creating a new one takes a moment.
    </p>
    <NuxtLink
      to="/"
      class="mt-6 inline-block rounded-lg bg-brand-600 px-4 py-2.5 font-medium text-white hover:bg-brand-700"
    >
      Create a profile
    </NuxtLink>
  </div>

  <div v-else-if="program && readiness && checklist">
    <NuxtLink
      :to="`/programmes/${program.id}`"
      class="text-sm font-medium text-brand-700 hover:underline"
    >
      Back to {{ program.name }}
    </NuxtLink>

    <h1 class="mt-3 text-2xl font-semibold tracking-tight">
      {{ program.name }}
    </h1>
    <p class="mt-1 text-ink-600">
      {{ program.institution }}. Applications close
      {{ formatDate(program.applicationDeadline) }}.
    </p>

    <div
      v-if="sessionLost"
      role="alert"
      data-testid="session-lost"
      class="mt-6 rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-900 ring-1 ring-amber-200"
    >
      <p class="font-medium">Your profile is no longer on the server.</p>
      <p class="mt-1">
        Data is held in memory, so restarting the server clears every profile
        and checklist. Nothing you do on this page will save until you create a
        new profile.
      </p>
      <NuxtLink
        to="/"
        class="mt-2 inline-block font-medium text-brand-700 underline"
      >
        Create a new profile
      </NuxtLink>
    </div>

    <p
      v-else-if="mutationError"
      role="alert"
      class="mt-6 rounded-lg bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800 ring-1 ring-rose-200"
    >
      {{ mutationError }}
    </p>

    <div class="mt-6 grid gap-5 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <div class="grid gap-5">
        <section class="rounded-xl border border-ink-200 bg-white p-6">
          <ReadinessScore
            :score="readiness.readinessScore"
            :completed="readiness.completedRequired"
            :total="readiness.totalRequired"
          />
        </section>

        <section
          class="rounded-xl border p-6"
          :class="
            requiredMissing.length > 0
              ? 'border-amber-200 bg-amber-50'
              : 'border-emerald-200 bg-emerald-50'
          "
          data-testid="missing-callout"
        >
          <h2 class="font-semibold">
            <template v-if="requiredMissing.length > 0">
              {{ requiredMissing.length }} required
              {{ requiredMissing.length === 1 ? 'item is' : 'items are' }} still
              missing
            </template>
            <template v-else>
              Every required item is complete
            </template>
          </h2>

          <ul
            v-if="requiredMissing.length > 0"
            class="mt-3 grid gap-2 text-sm"
            data-testid="missing-list"
          >
            <li
              v-for="missing in requiredMissing"
              :key="missing.requirementId"
              class="flex flex-wrap items-baseline justify-between gap-2"
              :data-testid="`missing-${missing.requirementId}`"
            >
              <span class="font-medium">{{ missing.title }}</span>
              <span class="text-ink-600">
                due {{ formatDate(missing.dueDate) }}
              </span>
            </li>
          </ul>

          <p v-else class="mt-2 text-sm text-emerald-900">
            Anything left below is optional and will not hold up your
            application.
          </p>

          <p
            v-if="optionalMissing.length > 0"
            class="mt-4 text-sm text-ink-600"
          >
            {{ optionalMissing.length }} optional
            {{ optionalMissing.length === 1 ? 'item is' : 'items are' }} also
            outstanding.
          </p>
        </section>

        <section class="rounded-xl border border-ink-200 bg-white">
          <h2 class="border-b border-ink-200 px-6 py-4 font-semibold">
            Checklist
          </h2>

          <div
            v-for="group in groupedItems"
            :key="group.type"
            :data-testid="`group-${group.type}`"
          >
            <h3
              class="border-b border-ink-100 bg-ink-50 px-6 py-2 text-sm font-medium text-ink-600"
            >
              {{ group.label }}
            </h3>

            <ul class="divide-y divide-ink-100">
              <li
                v-for="item in group.items"
                :key="item.id"
                class="px-6 py-4"
                :data-testid="`item-${item.requirementId}`"
              >
                <div class="flex items-start gap-3">
                  <input
                    :id="`complete-${item.requirementId}`"
                    type="checkbox"
                    class="mt-1 size-4 rounded border-ink-200 text-brand-600 focus:ring-brand-500"
                    :checked="item.status === 'COMPLETE'"
                    :disabled="!hydrated || savingIds.has(item.requirementId)"
                    :data-testid="`toggle-${item.requirementId}`"
                    @change="
                      toggleComplete(
                        item.requirementId,
                        ($event.target as HTMLInputElement).checked,
                      )
                    "
                  />

                  <div class="min-w-0 flex-1">
                    <label
                      :for="`complete-${item.requirementId}`"
                      class="flex flex-wrap items-baseline gap-2 font-medium"
                      :class="{
                        'text-ink-400 line-through': item.status === 'COMPLETE',
                      }"
                    >
                      {{ item.requirement.title }}
                      <span
                        v-if="!item.requirement.required"
                        class="rounded-full bg-ink-100 px-2 py-0.5 text-xs font-medium text-ink-600"
                      >
                        Optional
                      </span>
                    </label>

                    <p class="mt-1 text-sm text-ink-600">
                      {{ item.requirement.description }}
                    </p>

                    <div
                      class="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm"
                    >
                      <span class="text-ink-600">
                        Due
                        <time :datetime="item.dueDate">
                          {{ formatDate(item.dueDate) }}
                        </time>
                      </span>

                      <span class="text-ink-400">
                        {{ EVIDENCE_LABELS[item.requirement.evidenceType] }}
                      </span>

                      <label class="sr-only" :for="`status-${item.requirementId}`">
                        Status for {{ item.requirement.title }}
                      </label>
                      <select
                        :id="`status-${item.requirementId}`"
                        class="rounded-lg border border-ink-200 bg-white px-2 py-1 text-sm"
                        :value="item.status"
                        :disabled="!hydrated || savingIds.has(item.requirementId)"
                        :data-testid="`status-${item.requirementId}`"
                        @change="
                          setStatus(
                            item.requirementId,
                            ($event.target as HTMLSelectElement)
                              .value as ChecklistItemStatus,
                          )
                        "
                      >
                        <option
                          v-for="(label, value) in STATUS_LABELS"
                          :key="value"
                          :value="value"
                        >
                          {{ label }}
                        </option>
                      </select>

                      <button
                        type="button"
                        class="font-medium text-brand-700 hover:underline"
                        :data-testid="`notes-toggle-${item.requirementId}`"
                        @click="toggleNotes(item.requirementId, item.notes)"
                      >
                        {{
                          openNotes.has(item.requirementId)
                            ? 'Cancel'
                            : item.notes
                              ? 'Edit note'
                              : 'Add a note'
                        }}
                      </button>
                    </div>

                    <p
                      v-if="item.notes && !openNotes.has(item.requirementId)"
                      class="mt-2 rounded-lg bg-ink-50 px-3 py-2 text-sm text-ink-600"
                      :data-testid="`note-${item.requirementId}`"
                    >
                      {{ item.notes }}
                    </p>

                    <div
                      v-if="openNotes.has(item.requirementId)"
                      class="mt-3 grid gap-2"
                    >
                      <label class="sr-only" :for="`notes-${item.requirementId}`">
                        Note for {{ item.requirement.title }}
                      </label>
                      <textarea
                        :id="`notes-${item.requirementId}`"
                        v-model="noteDrafts[item.requirementId]"
                        rows="3"
                        maxlength="2000"
                        class="w-full rounded-lg border border-ink-200 px-3 py-2 text-sm focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
                        :data-testid="`notes-input-${item.requirementId}`"
                      />
                      <div>
                        <button
                          type="button"
                          class="rounded-lg bg-brand-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-60"
                          :disabled="!hydrated || savingIds.has(item.requirementId)"
                          :data-testid="`notes-save-${item.requirementId}`"
                          @click="saveNotes(item.requirementId)"
                        >
                          Save note
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </li>
            </ul>
          </div>
        </section>
      </div>

      <aside class="grid content-start gap-5">
        <section class="rounded-xl border border-ink-200 bg-white p-6">
          <h2 class="font-semibold">Next milestones</h2>
          <p
            v-if="readiness.nextMilestones.length === 0"
            class="mt-2 text-sm text-ink-600"
          >
            Nothing outstanding.
          </p>
          <TimelineView
            v-else
            class="mt-3"
            :events="readiness.nextMilestones"
          />
        </section>

        <section class="rounded-xl border border-ink-200 bg-white p-6">
          <h2 class="font-semibold">Full timeline</h2>
          <TimelineView class="mt-3" :events="timeline" />
        </section>
      </aside>
    </div>
  </div>
</template>
