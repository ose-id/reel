<script setup lang="ts">
import { AUDIO_FORMAT_INFO } from '@domain/audio'
import { computed, ref } from 'vue'
import SectionBlock from '@/components/ui/SectionBlock.vue'
import SizeBars from '@/components/visuals/SizeBars.vue'
import { content } from '@/content'
import { vReveal } from '@/directives/reveal'
import { audioSize, videoSize } from '@/utils/sizeEstimates'

/** Kalkulator ukuran: pengunjung mengatur panjang rekaman, ukuran tiap pilihan ikut berubah. */
const PRESETS = [
  { id: 'song', minutes: 4 },
  { id: 'lecture', minutes: 45 },
  { id: 'event', minutes: 120 },
] as const
const minutes = ref(45)

const audioRows = computed(() =>
  (['mp3', 'm4a', 'flac', 'wav'] as const).map((format) => ({
    name: AUDIO_FORMAT_INFO[format].label,
    note: content.value.formats.audio[format],
    size: audioSize(format, minutes.value * 60),
  })),
)
const videoRows = computed(() => {
  const seconds = minutes.value * 60
  const { video } = content.value.formats
  return [
    { ...video.small, size: videoSize('h264', 'small', seconds) },
    { ...video.balanced, size: videoSize('h264', 'balanced', seconds) },
    { ...video.high, size: videoSize('h264', 'high', seconds) },
    { ...video.h265, size: videoSize('h265', 'balanced', seconds) },
  ]
})
</script>

<template>
  <SectionBlock id="formats" :title="content.formats.title" :lead="content.formats.lead">
    <div v-reveal class="flex flex-col gap-4 bg-night p-6 text-white sm:p-8 lg:flex-row lg:items-center lg:gap-10">
      <p class="shrink-0 text-6xl font-bold tabular-nums lg:w-56">
        {{ minutes }}<span class="ml-2 text-xl font-medium text-white/60">min</span>
      </p>
      <label class="flex-1">
        <span class="text-sm text-white/70">{{ content.formats.length }}</span>
        <input v-model.number="minutes" type="range" min="1" max="180" class="mt-3 block w-full accent-emerald-300">
      </label>
      <div class="flex flex-wrap gap-2">
        <button
          v-for="preset in PRESETS"
          :key="preset.id"
          type="button"
          :aria-pressed="minutes === preset.minutes"
          class="cursor-pointer px-3 py-2 text-sm ring-1 ring-white/25 ring-inset transition-colors"
          :class="minutes === preset.minutes ? 'bg-white text-ink' : 'hover:bg-white/10'"
          @click="minutes = preset.minutes"
        >
          {{ content.formats.presets[preset.id] }}
        </button>
      </div>
    </div>

    <div class="mt-12 grid gap-12 lg:grid-cols-2">
      <SizeBars v-reveal :title="content.formats.audioTitle" :rows="audioRows" />
      <SizeBars v-reveal="120" :title="content.formats.videoTitle" :rows="videoRows" />
    </div>
    <p v-reveal class="mt-8 text-sm text-zinc-500">{{ content.formats.copy }} {{ content.formats.rough }}</p>
  </SectionBlock>
</template>
