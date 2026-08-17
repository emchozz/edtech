<script setup lang="ts">
const { profileId } = useCurrentProfileId()
</script>

<template>
  <div class="min-h-screen flex flex-col">
    <header class="border-b border-ink-200 bg-white">
      <div
        class="mx-auto flex max-w-6xl flex-wrap items-center gap-4 px-4 py-4 sm:px-6"
      >
        <NuxtLink to="/" class="flex items-center gap-2 font-semibold">
          <span
            class="grid size-8 place-items-center rounded-lg bg-brand-600 text-sm font-bold text-white"
            aria-hidden="true"
          >
            AR
          </span>
          <span>Admissions Readiness</span>
        </NuxtLink>

        <nav class="ml-auto flex items-center gap-1 text-sm" aria-label="Main">
          <NuxtLink
            to="/programmes"
            class="rounded-lg px-3 py-2 text-ink-600 hover:bg-ink-100 hover:text-ink-900"
            active-class="bg-ink-100 text-ink-900"
          >
            Programmes
          </NuxtLink>
          <NuxtLink
            to="/"
            class="rounded-lg px-3 py-2 text-ink-600 hover:bg-ink-100 hover:text-ink-900"
          >
            {{ profileId ? 'Your profile' : 'Get started' }}
          </NuxtLink>
        </nav>
      </div>
    </header>

    <main class="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6">
      <NuxtPage />
    </main>

    <footer class="border-t border-ink-200 bg-white">
      <div
        class="mx-auto max-w-6xl px-4 py-4 text-sm text-ink-400 sm:px-6"
      >
        Demonstration build. Data is held in memory and is cleared when the
        server restarts.
      </div>
    </footer>
  </div>
</template>
