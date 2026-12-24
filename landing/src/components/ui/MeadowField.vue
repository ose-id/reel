<script setup lang="ts">
import { useTemplateRef } from 'vue'
import { useMeadow } from '@/composables/useMeadow'
import type { MeadowLayer } from '@/utils/meadow'

/** Hiasan padang rumput yang bergoyang. Ukuran dan posisinya diatur pemakai lewat class. */
const props = defineProps<{ layer: MeadowLayer }>()

const canvas = useTemplateRef<HTMLCanvasElement>('canvas')
useMeadow(canvas, props.layer)
</script>

<template>
  <div class="pointer-events-none" aria-hidden="true">
    <canvas ref="canvas" class="block size-full" />
  </div>
</template>
