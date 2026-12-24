<script setup lang="ts">
import iconUrl from '@brand/icon.svg'
import { locale } from '@shared/locale'
import MeadowField from '@/components/visuals/MeadowField.vue'
import MeadowLife from '@/components/visuals/MeadowLife.vue'
import { content } from '@/content'

/** Kartu 1200×630 untuk preview link: judul di tengah supaya tetap utuh saat dipotong persegi. */
const SHOTS = import.meta.glob<string>('@screenshots/tour/*-3.png', { eager: true, import: 'default' })
const shot = Object.entries(SHOTS).find(([path]) => path.endsWith(`/${locale.value}-3.png`))?.[1]
</script>

<template>
  <div
    class="relative h-[630px] w-[1200px] overflow-hidden bg-linear-to-b from-sky-top via-sky-brand to-sky-bottom text-center text-white"
  >
    <p class="flex items-center justify-center gap-3 pt-9 text-3xl font-bold">
      <img :src="iconUrl" alt="" class="size-11">
      Reel
    </p>
    <h1 class="mt-5 font-display text-[78px] leading-[1.1] font-bold">
      <span v-for="(line, index) in content.hero.title" :key="index" class="block">{{ line }}</span>
    </h1>
    <p class="mt-5 text-2xl font-semibold tracking-wider text-white/90">MTS · MOV · MXF → MP4 · MP3 · WAV</p>

    <MeadowField layer="back" class="absolute inset-x-0 bottom-0 h-64" />
    <MeadowLife class="absolute inset-0" />
    <img :src="shot" alt="" class="absolute top-[368px] left-1/2 w-[760px] -translate-x-1/2 shadow-2xl shadow-black/40">
    <MeadowField layer="front" class="absolute inset-x-0 bottom-0 h-40" />
  </div>
</template>
