<script setup lang="ts">
import type { TimelineEvent } from '#shared/types'
import { MILESTONE_CLASSES, MILESTONE_LABELS, formatDate } from '../utils/format'

defineProps<{
  events: TimelineEvent[]
}>()
</script>

<template>
  <ol class="relative ml-3 border-l border-ink-200" data-testid="timeline">
    <li
      v-for="event in events"
      :key="event.id"
      class="relative py-3 pl-6"
      :data-testid="`timeline-${event.id}`"
    >
      <span
        class="absolute -left-[7px] top-5 size-3 rounded-full ring-4 ring-ink-50"
        :class="{
          'bg-emerald-500': event.status === 'COMPLETE',
          'bg-rose-500': event.status === 'OVERDUE',
          'bg-amber-500': event.status === 'DUE_SOON',
          'bg-ink-200': event.status === 'UPCOMING',
        }"
        aria-hidden="true"
      />

      <div class="flex flex-wrap items-baseline justify-between gap-2">
        <p
          class="font-medium"
          :class="{
            'text-ink-400 line-through': event.status === 'COMPLETE',
            'font-semibold': event.relatedRequirementId === null,
          }"
        >
          {{ event.title }}
        </p>
        <span
          class="rounded-full px-2 py-0.5 text-xs font-medium ring-1"
          :class="MILESTONE_CLASSES[event.status]"
        >
          {{ MILESTONE_LABELS[event.status] }}
        </span>
      </div>

      <p class="mt-0.5 text-sm text-ink-600">
        <time :datetime="event.date">{{ formatDate(event.date) }}</time>
      </p>
    </li>
  </ol>
</template>
