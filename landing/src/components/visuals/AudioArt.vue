<script setup lang="ts">
/** Ilustrasi video → audio: garis mengalir dari kamera ke batang suara. */
const BARS = [28, 48, 36, 60, 42, 54, 30]
</script>

<template>
  <svg class="h-44 w-64" viewBox="0 0 256 176" aria-hidden="true">
    <path
      d="M76 72 C 120 72, 120 112, 164 112"
      class="fill-none stroke-white motion-safe:animate-flow"
      stroke-width="4"
      stroke-dasharray="8 8"
    />
    <circle cx="62" cy="72" r="40" class="fill-white" />
    <path d="M44 60h26v24H44zm29 8 11-7v22l-11-7z" class="fill-night" />
    <g transform="translate(164 112)">
      <rect
        v-for="(height, index) in BARS"
        :key="index"
        :x="index * 11"
        :y="-height / 2"
        width="6"
        :height="height"
        rx="3"
        class="origin-center fill-emerald-300 [transform-box:fill-box] motion-safe:animate-bar"
        :style="{ animationDelay: `${index * -170}ms` }"
      />
    </g>
  </svg>
</template>
