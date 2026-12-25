<script setup lang="ts">
/** Penjelasan yang disimpan satu baris sampai diminta. */
defineProps<{ title: string; more: string }>()
</script>

<template>
  <details class="group border-b border-zinc-200 px-4 py-3 last:border-b-0 dark:border-zinc-800">
    <summary class="flex list-none items-baseline justify-between gap-2 [&::-webkit-details-marker]:hidden">
      <span class="font-medium">{{ title }}</span>
      <span class="shrink-0 text-xs text-zinc-500 underline underline-offset-2 group-open:hidden">{{ more }}</span>
      <span class="hidden text-zinc-500 group-open:inline" aria-hidden="true">−</span>
    </summary>
    <div class="pt-3">
      <slot />
    </div>
  </details>
</template>
