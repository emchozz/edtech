<script setup lang="ts">
import { formatPercent } from '../utils/format'

const props = defineProps<{
  score: number
  completed: number
  total: number
}>()

const percent = computed(() => Math.round(props.score * 100))

// A ring rather than a bar, because the score is the one number on the page that
// should be readable at a glance from across the room.
const RADIUS = 52
const CIRCUMFERENCE = 2 * Math.PI * RADIUS

const dashOffset = computed(
  () => CIRCUMFERENCE - (percent.value / 100) * CIRCUMFERENCE,
)

const ringClass = computed(() => {
  if (percent.value >= 100) return 'text-emerald-500'
  if (percent.value >= 50) return 'text-brand-500'
  return 'text-amber-500'
})
</script>

<template>
  <div class="flex items-center gap-5">
    <div class="relative shrink-0">
      <svg
        width="128"
        height="128"
        viewBox="0 0 128 128"
        role="img"
        :aria-label="`Readiness ${percent} per cent, ${completed} of ${total} required items complete`"
      >
        <circle
          cx="64"
          cy="64"
          :r="RADIUS"
          fill="none"
          stroke="currentColor"
          stroke-width="12"
          class="text-ink-100"
        />
        <circle
          cx="64"
          cy="64"
          :r="RADIUS"
          fill="none"
          stroke="currentColor"
          stroke-width="12"
          stroke-linecap="round"
          :stroke-dasharray="CIRCUMFERENCE"
          :stroke-dashoffset="dashOffset"
          transform="rotate(-90 64 64)"
          :class="[ringClass, 'transition-[stroke-dashoffset] duration-500']"
        />
      </svg>
      <div
        class="pointer-events-none absolute inset-0 grid place-items-center"
        aria-hidden="true"
      >
        <span class="text-2xl font-semibold" data-testid="readiness-percent">
          {{ formatPercent(score) }}
        </span>
      </div>
    </div>

    <div>
      <h2 class="font-semibold">Readiness</h2>
      <p class="mt-1 text-sm text-ink-600">
        <span data-testid="readiness-fraction">
          {{ completed }} of {{ total }}
        </span>
        required items complete.
      </p>
      <p class="mt-2 max-w-xs text-sm text-ink-400">
        Optional items are shown on the checklist but do not count towards this
        score.
      </p>
    </div>
  </div>
</template>
