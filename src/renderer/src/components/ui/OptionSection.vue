<script setup lang="ts">
/** Satu blok pengaturan di panel samping: judul, kontrol (slot), dan keterangan opsional. */
defineProps<{ title: string; unit?: string; hint?: string }>()
</script>

<template>
  <section class="border-b border-zinc-200 p-4 last:border-b-0 dark:border-zinc-800">
    <h2 class="mb-1.5 font-medium">
      {{ title }} <span v-if="unit" class="font-normal text-zinc-500">{{ unit }}</span>
    </h2>
    <slot />
    <p v-if="hint" class="mt-1.5 text-xs leading-relaxed text-zinc-500">{{ hint }}</p>
  </section>
</template>
