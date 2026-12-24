<script setup lang="ts">
import { locale } from '@shared/locale'
import { computed, onBeforeUnmount, ref, useTemplateRef, watch } from 'vue'
import { useInView } from '@/composables/useInView'
import { prefersReducedMotion } from '@/composables/useLoop'
import { content } from '@/content'

/**
 * Tur aplikasi: screenshot asli tiap langkah, berganti sendiri selama terlihat. Berhenti saat
 * kursor di atasnya; dengan gerakan dikurangi, hanya berganti lewat tombol.
 */
const STEP_MS = 3500
const SHOTS = import.meta.glob<string>('@screenshots/tour/*.png', { eager: true, import: 'default' })

const shots = computed(() =>
  content.value.hero.tour.map((title, index) => ({
    title,
    src: Object.entries(SHOTS).find(([path]) => path.endsWith(`/${locale.value}-${index + 1}.png`))?.[1],
  })),
)

const root = useTemplateRef<HTMLElement>('root')
const inView = useInView(root)
const active = ref(0)
const paused = ref(false)
const playing = computed(() => inView.value && !paused.value && !prefersReducedMotion())

let timer: ReturnType<typeof setTimeout> | undefined
watch(
  [playing, active],
  () => {
    clearTimeout(timer)
    if (playing.value) {
      timer = setTimeout(() => {
        active.value = (active.value + 1) % shots.value.length
      }, STEP_MS)
    }
  },
  { immediate: true },
)
onBeforeUnmount(() => clearTimeout(timer))
</script>

<template>
  <div ref="root" @pointerenter="paused = true" @pointerleave="paused = false">
    <ol class="mb-3 grid grid-cols-4 gap-1 text-left text-xs sm:gap-3 sm:text-sm">
      <li v-for="(shot, index) in shots" :key="index">
        <button
          type="button"
          :aria-current="active === index ? 'step' : undefined"
          class="flex h-full w-full cursor-pointer flex-col text-left transition-opacity"
          :class="active === index ? 'opacity-100' : 'opacity-60 hover:opacity-100'"
          @click="active = index"
        >
          <span class="block h-1 bg-white/30">
            <!-- Garis waktu langkah aktif; `key` mengulang animasinya tiap ganti langkah. -->
            <span
              v-if="active === index"
              :key="`${index}-${playing}`"
              class="block h-full origin-left bg-white"
              :class="{ 'animate-[fill_linear]': playing }"
              :style="{ animationDuration: `${STEP_MS}ms` }"
            />
          </span>
          <span class="mt-2 block font-medium">{{ index + 1 }}. {{ shot.title }}</span>
        </button>
      </li>
    </ol>

    <div class="relative aspect-[1440/826] bg-white shadow-2xl shadow-black/30">
      <img
        v-for="(shot, index) in shots"
        :key="index"
        :src="shot.src"
        :alt="active === index ? `${content.hero.screenshotAlt}: ${shot.title}` : ''"
        :aria-hidden="active !== index"
        width="1440"
        height="826"
        class="absolute inset-0 size-full transition-[opacity,scale] duration-700"
        :class="active === index ? 'opacity-100' : 'scale-[0.98] opacity-0'"
      >
    </div>
  </div>
</template>
