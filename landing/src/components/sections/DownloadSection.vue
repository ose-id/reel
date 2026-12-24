<script setup lang="ts">
import DownloadButton from '@/components/ui/DownloadButton.vue'
import MeadowField from '@/components/visuals/MeadowField.vue'
import MeadowLife from '@/components/visuals/MeadowLife.vue'
import { content } from '@/content'
import { vReveal } from '@/directives/reveal'
</script>

<template>
  <section class="relative overflow-hidden bg-linear-to-b from-sky-top to-sky-bottom text-center text-white">
    <div v-reveal class="relative z-10 px-4 pt-20 sm:pt-28">
      <!-- Satu baris di semua lebar: ukuran huruf mengikuti lebar layar. -->
      <h2 class="font-display text-[clamp(1.3rem,6vw,6rem)] leading-[1.25] font-bold whitespace-nowrap">
        {{ content.cta.title }}
      </h2>
      <p class="mx-auto mt-10 max-w-md text-white/85 sm:mt-14 sm:text-lg">{{ content.cta.lead }}</p>
      <DownloadButton class="mt-8" />
    </div>
    <div class="relative mt-6 h-64 sm:h-80">
      <MeadowField layer="back" class="absolute inset-0" />
      <MeadowField layer="front" class="absolute inset-x-0 bottom-0 h-48 sm:h-60" />
      <MeadowLife class="absolute inset-0" />
    </div>
  </section>
</template>
