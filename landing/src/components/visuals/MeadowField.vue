<script setup lang="ts">
import { useTemplateRef } from 'vue'
import { useMeadow } from '@/composables/useMeadow'
import type { MeadowLayer } from '@/utils/meadow/geometry'

/** Hiasan padang rumput yang bergoyang. Ukuran dan posisinya diatur pemakai lewat class. */
const props = defineProps<{
  layer: MeadowLayer
  /** Batas kerapatan piksel kanvas; turunkan untuk rumput yang memang diburamkan. */
  maxScale?: number
}>()

const canvas = useTemplateRef<HTMLCanvasElement>('canvas')
useMeadow(canvas, props.layer, props.maxScale)
</script>

<template>
  <div class="pointer-events-none" aria-hidden="true">
    <canvas ref="canvas" class="block size-full" />
  </div>
</template>
