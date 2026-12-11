<script setup lang="ts" generic="T extends string | number">
/** Pilihan tunggal berbentuk tombol berjejer, mis. bitrate 128 / 192 / 320. */
defineProps<{
  options: readonly { value: T; label: string }[]
  /** Label untuk pembaca layar. */
  label: string
  disabled?: boolean
}>()
const model = defineModel<T>({ required: true })
</script>

<template>
  <fieldset class="flex border border-zinc-300 dark:border-zinc-700">
    <legend class="sr-only">{{ label }}</legend>
    <button
      v-for="option in options"
      :key="option.value"
      type="button"
      :aria-pressed="model === option.value"
      :disabled="disabled"
      class="flex-1 px-3 py-1 whitespace-nowrap tabular-nums not-first:border-l not-first:border-zinc-300 disabled:cursor-not-allowed dark:not-first:border-zinc-700"
      :class="
        model === option.value
          ? 'bg-zinc-900 font-medium text-white dark:bg-zinc-100 dark:text-zinc-900'
          : 'text-zinc-600 hover:bg-zinc-100 disabled:hover:bg-transparent dark:text-zinc-400 dark:hover:bg-zinc-900'
      "
      @click="model = option.value"
    >
      {{ option.label }}
    </button>
  </fieldset>
</template>
