<script setup lang="ts">
defineProps<{
  label: string
  fieldId: string
  error?: string
  hint?: string
  optional?: boolean
}>()
</script>

<template>
  <div>
    <label :for="fieldId" class="block text-sm font-medium text-ink-900">
      {{ label }}
      <span v-if="optional" class="font-normal text-ink-400">(optional)</span>
    </label>

    <p v-if="hint" :id="`${fieldId}-hint`" class="mt-1 text-sm text-ink-400">
      {{ hint }}
    </p>

    <div class="mt-2">
      <slot :described-by="hint ? `${fieldId}-hint` : undefined" />
    </div>

    <p
      v-if="error"
      :id="`${fieldId}-error`"
      role="alert"
      class="mt-2 text-sm font-medium text-rose-700"
    >
      {{ error }}
    </p>
  </div>
</template>
