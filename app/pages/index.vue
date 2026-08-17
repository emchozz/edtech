<script setup lang="ts">
import { createProfileSchema, updateProfileSchema } from '#shared/schemas'
import type { EducationLevel, StudentProfile } from '#shared/types'
import { EDUCATION_LEVEL_LABELS } from '../utils/format'

const CREATE_PROFILE = /* GraphQL */ `
  mutation CreateProfile($input: CreateProfileInput!) {
    createProfile(input: $input) {
      id
      name
      email
      educationLevel
      gpa
      targetTerm
      testScores {
        label
        score
      }
    }
  }
`

const UPDATE_PROFILE = /* GraphQL */ `
  mutation UpdateProfile($id: ID!, $input: UpdateProfileInput!) {
    updateProfile(id: $id, input: $input) {
      id
      name
      email
      educationLevel
      gpa
      targetTerm
      testScores {
        label
        score
      }
    }
  }
`

const PROFILE = /* GraphQL */ `
  query Profile($id: ID!) {
    profile(id: $id) {
      id
      name
      email
      educationLevel
      gpa
      targetTerm
      testScores {
        label
        score
      }
    }
  }
`

const router = useRouter()
const { profileId, setProfileId, clearProfileId } = useCurrentProfileId()
const hydrated = useHydrated()

/**
 * Numeric fields are typed as string | number on purpose.
 *
 * Vue casts v-model on an <input type="number"> to a number once the field has
 * a value, but leaves it as an empty string when it is blank, so these bindings
 * genuinely hold both types and the conversion below has to cope with each.
 */
const form = reactive({
  name: '',
  email: '',
  educationLevel: 'BACHELORS' as EducationLevel,
  gpa: '' as string | number,
  targetTerm: 'Autumn 2027',
  testScores: [] as Array<{ label: string; score: string | number }>,
})

function isBlank(value: string | number): boolean {
  return typeof value === 'number' ? Number.isNaN(value) : value.trim() === ''
}

function toOptionalNumber(value: string | number): number | null {
  if (isBlank(value)) return null

  return typeof value === 'number' ? value : Number(value)
}

const errors = ref<Record<string, string>>({})
const formError = ref<string | null>(null)
const submitting = ref(false)
const saved = ref(false)
const isEditing = computed(() => Boolean(profileId.value))

// The profile id only exists in the browser, so this load runs on the client.
watch(
  profileId,
  async (id) => {
    if (!id) return

    try {
      const data = await graphqlRequest<{ profile: StudentProfile | null }>(
        PROFILE,
        { id },
      )

      // The server does not know this id. Almost always it is left over from
      // before a restart, since the store is in memory. Dropping it puts the
      // page back into intake rather than offering an edit form that could
      // never save.
      if (!data.profile) {
        clearProfileId()
        return
      }

      form.name = data.profile.name
      form.email = data.profile.email
      form.educationLevel = data.profile.educationLevel
      form.gpa = data.profile.gpa === null ? '' : String(data.profile.gpa)
      form.targetTerm = data.profile.targetTerm
      form.testScores = data.profile.testScores.map((score) => ({
        label: score.label,
        score: String(score.score),
      }))
    } catch (error) {
      // Same treatment for an explicit NOT_FOUND. Any other failure leaves the
      // id alone, since a network blip should not silently discard the profile
      // the student is working on.
      if (error instanceof GraphqlRequestError && error.code === 'NOT_FOUND') {
        clearProfileId()
      }
    }
  },
  { immediate: true },
)

function addTestScore() {
  form.testScores.push({ label: '', score: '' })
}

function removeTestScore(index: number) {
  form.testScores.splice(index, 1)
}

/** Turns the string-backed form into the shape the API expects. */
function buildInput() {
  return {
    name: form.name,
    email: form.email,
    educationLevel: form.educationLevel,
    gpa: toOptionalNumber(form.gpa),
    targetTerm: form.targetTerm,
    testScores: form.testScores
      .filter((score) => !isBlank(score.label) || !isBlank(score.score))
      .map((score) => ({
        label: String(score.label),
        // A half-filled row stays NaN so Zod reports it rather than silently
        // sending a zero.
        score: toOptionalNumber(score.score) ?? Number.NaN,
      })),
  }
}

async function submit() {
  errors.value = {}
  formError.value = null
  saved.value = false

  const input = buildInput()

  // Client-side check first, using the same schema the resolver runs, so the
  // feedback is immediate. The server validates again regardless.
  const schema = isEditing.value ? updateProfileSchema : createProfileSchema
  const parsed = schema.safeParse(input)

  if (!parsed.success) {
    errors.value = Object.fromEntries(
      parsed.error.issues.map((issue) => [
        issue.path.length > 0 ? issue.path.join('.') : '_form',
        issue.message,
      ]),
    )
    return
  }

  submitting.value = true

  async function createAndContinue() {
    const data = await graphqlRequest<{ createProfile: { id: string } }>(
      CREATE_PROFILE,
      { input },
    )
    setProfileId(data.createProfile.id)
    await router.push('/programmes')
  }

  try {
    if (isEditing.value && profileId.value) {
      try {
        await graphqlRequest(UPDATE_PROFILE, { id: profileId.value, input })
        saved.value = true
      } catch (error) {
        // The profile disappeared between loading this page and saving it,
        // which happens whenever the server restarts mid-session. Everything
        // typed is already valid, so it is saved as a new profile rather than
        // handed back with an error the student cannot act on.
        if (
          error instanceof GraphqlRequestError &&
          error.code === 'NOT_FOUND'
        ) {
          clearProfileId()
          await createAndContinue()
        } else {
          throw error
        }
      }
    } else {
      await createAndContinue()
    }
  } catch (error) {
    if (error instanceof GraphqlRequestError && error.issues.length > 0) {
      errors.value = Object.fromEntries(
        error.issues.map((issue) => [issue.path, issue.message]),
      )
    } else {
      formError.value =
        error instanceof Error ? error.message : 'Something went wrong.'
    }
  } finally {
    submitting.value = false
  }
}

const inputClass =
  'w-full rounded-lg border border-ink-200 bg-white px-3 py-2 text-ink-900 shadow-sm placeholder:text-ink-400 focus:border-brand-500 focus:ring-2 focus:ring-brand-100'
</script>

<template>
  <div class="grid gap-10 lg:grid-cols-[minmax(0,1fr)_20rem]">
    <div>
      <h1 class="text-2xl font-semibold tracking-tight">
        {{ isEditing ? 'Your profile' : 'Tell us about you' }}
      </h1>
      <p class="mt-2 max-w-prose text-ink-600">
        {{
          isEditing
            ? 'Update your details. Your checklists and readiness scores are unaffected.'
            : 'A short intake so we can work out what your target programme still needs from you.'
        }}
      </p>

      <form class="mt-8 grid gap-6" novalidate @submit.prevent="submit">
        <p
          v-if="formError"
          role="alert"
          class="rounded-lg bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800 ring-1 ring-rose-200"
        >
          {{ formError }}
        </p>

        <p
          v-if="errors._form"
          role="alert"
          class="rounded-lg bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800 ring-1 ring-rose-200"
        >
          {{ errors._form }}
        </p>

        <p
          v-if="saved"
          role="status"
          class="rounded-lg bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800 ring-1 ring-emerald-200"
        >
          Profile saved.
        </p>

        <FormField label="Full name" field-id="name" :error="errors.name">
          <input
            id="name"
            v-model="form.name"
            data-testid="name"
            type="text"
            autocomplete="name"
            :class="inputClass"
            :aria-invalid="Boolean(errors.name)"
          />
        </FormField>

        <FormField label="Email address" field-id="email" :error="errors.email">
          <input
            id="email"
            v-model="form.email"
            data-testid="email"
            type="email"
            autocomplete="email"
            :class="inputClass"
            :aria-invalid="Boolean(errors.email)"
          />
        </FormField>

        <div class="grid gap-6 sm:grid-cols-2">
          <FormField
            label="Highest level of education"
            field-id="educationLevel"
            :error="errors.educationLevel"
          >
            <select
              id="educationLevel"
              v-model="form.educationLevel"
              data-testid="educationLevel"
              :class="inputClass"
            >
              <option
                v-for="(label, value) in EDUCATION_LEVEL_LABELS"
                :key="value"
                :value="value"
              >
                {{ label }}
              </option>
            </select>
          </FormField>

          <FormField
            label="GPA"
            field-id="gpa"
            optional
            hint="On a 0 to 5 scale."
            :error="errors.gpa"
          >
            <input
              id="gpa"
              v-model="form.gpa"
              data-testid="gpa"
              type="number"
              step="0.01"
              min="0"
              max="5"
              :class="inputClass"
              :aria-invalid="Boolean(errors.gpa)"
            />
          </FormField>
        </div>

        <FormField
          label="Target term"
          field-id="targetTerm"
          hint="For example, Autumn 2027."
          :error="errors.targetTerm"
        >
          <input
            id="targetTerm"
            v-model="form.targetTerm"
            data-testid="targetTerm"
            type="text"
            :class="inputClass"
            :aria-invalid="Boolean(errors.targetTerm)"
          />
        </FormField>

        <fieldset class="rounded-xl border border-ink-200 bg-white p-4">
          <legend class="px-1 text-sm font-medium">
            Test scores <span class="text-ink-400">(optional)</span>
          </legend>

          <p v-if="form.testScores.length === 0" class="text-sm text-ink-400">
            None added yet.
          </p>

          <div
            v-for="(score, index) in form.testScores"
            :key="index"
            class="mt-3 grid gap-3 sm:grid-cols-[minmax(0,1fr)_8rem_auto]"
          >
            <input
              v-model="score.label"
              type="text"
              :aria-label="`Test name ${index + 1}`"
              placeholder="IELTS"
              :class="inputClass"
            />
            <input
              v-model="score.score"
              type="number"
              step="0.1"
              :aria-label="`Score ${index + 1}`"
              placeholder="7.5"
              :class="inputClass"
            />
            <button
              type="button"
              class="rounded-lg px-3 py-2 text-sm font-medium text-rose-700 hover:bg-rose-50"
              @click="removeTestScore(index)"
            >
              Remove
            </button>
          </div>

          <p
            v-if="errors.testScores"
            role="alert"
            class="mt-2 text-sm font-medium text-rose-700"
          >
            {{ errors.testScores }}
          </p>

          <button
            type="button"
            class="mt-4 rounded-lg border border-ink-200 px-3 py-2 text-sm font-medium hover:bg-ink-100"
            @click="addTestScore"
          >
            Add a test score
          </button>
        </fieldset>

        <div class="flex items-center gap-3">
          <button
            type="submit"
            data-testid="submit-profile"
            class="rounded-lg bg-brand-600 px-4 py-2.5 font-medium text-white shadow-sm hover:bg-brand-700 disabled:opacity-60"
            :disabled="submitting || !hydrated"
          >
            {{
              submitting
                ? 'Saving...'
                : isEditing
                  ? 'Save changes'
                  : 'Continue to programmes'
            }}
          </button>

          <NuxtLink
            v-if="isEditing"
            to="/programmes"
            class="text-sm font-medium text-brand-700 hover:underline"
          >
            Browse programmes
          </NuxtLink>
        </div>
      </form>
    </div>

    <aside class="lg:pt-16">
      <div class="rounded-xl border border-ink-200 bg-white p-5">
        <h2 class="font-semibold">How this works</h2>
        <ol class="mt-3 grid gap-3 text-sm text-ink-600">
          <li>1. Create a profile.</li>
          <li>2. Choose a target programme.</li>
          <li>
            3. We generate a checklist, with each item due a set number of days
            before that programme's deadline.
          </li>
          <li>
            4. Mark items off. The readiness score, the missing list, and the
            timeline all recalculate as you go.
          </li>
        </ol>
      </div>
    </aside>
  </div>
</template>
