<script setup lang="ts">
import { locale } from '@shared/locale'
import { computed } from 'vue'
import ButtonLink from '@/components/ui/ButtonLink.vue'
import DownloadButton from '@/components/ui/DownloadButton.vue'
import AppTour from '@/components/visuals/AppTour.vue'
import MeadowField from '@/components/visuals/MeadowField.vue'
import MeadowLife from '@/components/visuals/MeadowLife.vue'
import { useLatestRelease } from '@/composables/useLatestRelease'
import { content, SOURCE_FORMATS } from '@/content'
import { vReveal } from '@/directives/reveal'

const release = useLatestRelease()
const meta = computed(() => {
  const { version, sizeMb } = release.value
  const size = sizeMb && `${sizeMb.toLocaleString(locale.value, { maximumFractionDigits: 1 })} MB`
  return [version, size, ...content.value.hero.meta].filter(Boolean).join(' · ')
})
</script>

<template>
  <section id="top" class="relative overflow-hidden bg-linear-to-b from-sky-top via-sky-brand to-sky-bottom text-white">
    <div v-reveal class="mx-auto max-w-6xl px-4 pt-28 text-center sm:px-6 sm:pt-32">
      <h1 class="font-display text-5xl leading-[1.12] font-bold sm:text-7xl lg:text-8xl">
        <span
          v-for="(line, index) in content.hero.title"
          :key="index"
          class="block text-balance motion-safe:animate-rise"
          :style="{ animationDelay: `${index * 140}ms` }"
        >
          {{ line }}
        </span>
      </h1>
      <p
        class="mx-auto mt-6 max-w-3xl text-balance text-white/85 motion-safe:animate-rise motion-safe:[animation-delay:300ms] sm:text-lg"
      >
        {{ content.hero.lead }}
      </p>
      <div
        class="mt-8 flex flex-col items-center justify-center gap-3 motion-safe:animate-rise motion-safe:[animation-delay:420ms] sm:flex-row"
      >
        <DownloadButton />
        <ButtonLink href="#how" variant="ghost">
          <svg class="size-3 fill-current" viewBox="0 0 12 12" aria-hidden="true"><path d="M2 1v10l9-5z" /></svg>
          {{ content.hero.how }}
        </ButtonLink>
      </div>
      <p class="mt-4 text-xs text-white/70">{{ meta }}</p>
    </div>

    <!-- Screenshot diapit dua lapis rumput supaya tampak muncul dari padang. -->
    <div class="relative mt-10 sm:mt-12">
      <MeadowField layer="back" class="absolute inset-x-0 bottom-0 h-[75%]" />
      <div v-reveal class="relative mx-auto max-w-3xl px-4 pb-28 sm:px-6 sm:pb-36">
        <!-- Animasi masuk dipisah dari `v-reveal`: keduanya mengatur opacity dan bisa saling menahan. -->
        <div class="motion-safe:animate-rise-far">
          <AppTour />
        </div>
      </div>
      <MeadowField layer="front" class="absolute inset-x-0 bottom-0 h-44 sm:h-72" />
      <MeadowLife class="absolute inset-0" />
      <ul
        v-reveal
        :aria-label="content.hero.formatsLabel"
        class="absolute inset-x-0 bottom-5 flex flex-wrap justify-center gap-x-6 gap-y-1 px-4 text-sm font-semibold tracking-wider text-white/90 sm:bottom-8 sm:gap-x-12 sm:text-lg"
      >
        <li v-for="format in SOURCE_FORMATS" :key="format">{{ format }}</li>
      </ul>
    </div>
  </section>
</template>
