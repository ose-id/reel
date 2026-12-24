<script setup lang="ts">
/** Kupu-kupu dan serbuk sari yang melayang di atas rumput. Hiasan saja; hilang bila gerakan dikurangi. */
const BUTTERFLIES = [
  { x: 5, y: 46, size: 30, color: '#ffffff', seconds: 13, delay: 0 },
  { x: 16, y: 24, size: 20, color: '#ffe27a', seconds: 17, delay: -6 },
  { x: 78, y: 32, size: 24, color: '#ffb86b', seconds: 15, delay: -3 },
  { x: 89, y: 58, size: 32, color: '#ffffff', seconds: 19, delay: -11 },
]

// Posisi tersebar tetapi tetap sama tiap render (rasio emas), jadi tanpa angka acak.
const POLLEN = Array.from({ length: 24 }, (_, i) => ({
  x: (i * 61.8) % 100,
  y: 8 + ((i * 17) % 45),
  size: 3 + (i % 3) * 2,
  drift: ((i * 29) % 80) - 40,
  seconds: 7 + (i % 5) * 1.6,
  delay: -((i * 1.7) % 12),
}))
</script>

<template>
  <div class="pointer-events-none overflow-hidden motion-reduce:hidden" aria-hidden="true">
    <span
      v-for="(dot, index) in POLLEN"
      :key="index"
      class="absolute animate-pollen rounded-full bg-amber-50 opacity-0 shadow-[0_0_8px_2px] shadow-amber-100/70"
      :style="{
        left: `${dot.x}%`,
        bottom: `${dot.y}%`,
        width: `${dot.size}px`,
        height: `${dot.size}px`,
        '--drift': `${dot.drift}px`,
        animationDuration: `${dot.seconds}s`,
        animationDelay: `${dot.delay}s`,
      }"
    />
    <span
      v-for="(butterfly, index) in BUTTERFLIES"
      :key="index"
      class="absolute animate-flutter"
      :style="{
        left: `${butterfly.x}%`,
        bottom: `${butterfly.y}%`,
        color: butterfly.color,
        animationDuration: `${butterfly.seconds}s`,
        animationDelay: `${butterfly.delay}s`,
      }"
    >
      <!-- Kepak sayap: lebar gambar dikempiskan bolak-balik. -->
      <svg
        class="block animate-flap fill-current drop-shadow-sm"
        :width="butterfly.size"
        viewBox="0 0 32 24"
        aria-hidden="true"
      >
        <path d="M15.4 11C12 2 3 0 1.5 4.5S6 12.5 13 12.5c-6 .5-8 4-6.2 7.3S14 21 15.4 14z" />
        <path d="M16.6 11C20 2 29 0 30.5 4.5S26 12.5 19 12.5c6 .5 8 4 6.2 7.3S18 21 16.6 14z" />
        <rect x="15.2" y="7" width="1.6" height="11" rx="0.8" class="fill-night" />
      </svg>
    </span>
  </div>
</template>
