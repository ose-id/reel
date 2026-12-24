<script setup lang="ts">
import { vReveal } from '@/directives/reveal'

/** Bagian halaman: judul (satu elemen per baris) di kiri, penjelasan (jika ada) di kanan. */
defineProps<{ id: string; title: string[]; lead?: string }>()
</script>

<template>
  <section :id="id" class="scroll-mt-20 py-20 sm:py-28">
    <div class="mx-auto max-w-6xl px-4 sm:px-6">
      <div v-reveal class="grid gap-4 lg:grid-cols-[3fr_2fr] lg:items-end lg:gap-12">
        <h2 class="font-display text-[clamp(1.9rem,8vw,3.75rem)] leading-[1.15] font-bold">
          <span v-for="line in title" :key="line" class="block">{{ line }}</span>
        </h2>
        <p v-if="lead" class="max-w-md text-lg text-pretty text-zinc-600 lg:justify-self-end">{{ lead }}</p>
      </div>
      <div class="mt-12">
        <slot />
      </div>
    </div>
  </section>
</template>
