<script setup lang="ts">
import MeadowField from './MeadowField.vue'

/** Kartu biru malam dengan rumput buram di bawah; ilustrasi diisi lewat slot. */
defineProps<{ title: string; body: string }>()
</script>

<template>
  <article class="relative flex min-h-88 flex-col overflow-hidden bg-night text-white">
    <MeadowField layer="back" :max-scale="1" class="absolute inset-x-0 bottom-0 h-44 opacity-70 blur-[2px]" />
    <div class="absolute inset-x-0 bottom-0 h-40 bg-linear-to-t from-meadow/90 to-transparent" />
    <div class="relative flex grow items-center justify-center p-6">
      <slot />
    </div>
    <div class="relative px-6 pb-8 text-center">
      <h3 class="text-xl font-semibold">{{ title }}</h3>
      <p class="mx-auto mt-2 max-w-md text-sm leading-relaxed text-pretty text-white/75">{{ body }}</p>
    </div>
  </article>
</template>
