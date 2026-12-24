<script setup lang="ts">
import type { VideoFormat } from '@domain/video'
import { computed } from 'vue'
import { t } from '../../i18n'

/** Penjelasan format video terpilih, agar pengguna tahu kapan memakai yang mana. */
const props = defineProps<{
  format: VideoFormat
  /** Perkiraan ukuran file yang belum dikonversi (sudah diformat); null = tidak ada. */
  queueSize: string | null
}>()

const guide = computed(() => t.value.video.formats[props.format])
</script>

<template>
  <div class="space-y-3">
    <dl class="space-y-2">
      <div>
        <dt class="text-xs text-zinc-500">{{ t.video.how }}</dt>
        <dd>{{ guide.how }}</dd>
      </div>
      <div>
        <dt class="text-xs text-zinc-500">{{ t.guide.bestFor }}</dt>
        <dd>{{ guide.bestFor }}</dd>
      </div>
    </dl>

    <p v-if="queueSize" class="text-xs tabular-nums">
      {{ t.guide.queueEstimate }}
      <span class="font-medium">{{ queueSize }}</span>
    </p>

    <p v-if="format !== 'copy'" class="text-xs leading-relaxed text-zinc-500">{{ t.video.roughEstimate }}</p>
  </div>
</template>
