<script setup lang="ts">
import {
  AUDIO_FORMAT_INFO,
  AUDIO_FORMATS,
  type AudioBitrate,
  type AudioFormat,
  estimateOutputSize,
} from '@domain/audio'
import { computed } from 'vue'
import { t } from '../../i18n'
import { formatMegabytes } from '../../utils/format'

/** Penjelasan format terpilih + perbandingan ukuran semua format, agar pengguna bisa memilih dengan sadar. */
const props = defineProps<{
  format: AudioFormat
  bitrate: AudioBitrate
  /** Perkiraan ukuran file yang belum dikonversi (sudah diformat); null = tidak ada. */
  queueSize: string | null
}>()

const SECONDS_PER_MINUTE = 60

const guide = computed(() => t.value.audio.guide[props.format])

// Ukuran per menit semua format, untuk grafik batang perbandingan.
const comparison = computed(() => {
  const rows = AUDIO_FORMATS.map((format) => {
    const info = AUDIO_FORMAT_INFO[format]
    return {
      format,
      size: estimateOutputSize(format, props.bitrate, SECONDS_PER_MINUTE),
      label: info.lossless ? info.label : `${info.label} ${props.bitrate}`,
    }
  })
  const largest = Math.max(...rows.map((row) => row.size.max))
  return rows.map((row) => ({ ...row, width: `${Math.max(3, (row.size.max / largest) * 100)}%` }))
})
</script>

<template>
  <div class="space-y-3">
    <figure>
      <figcaption class="mb-1.5 text-xs text-zinc-500">{{ t.audio.perMinute }}</figcaption>
      <ul class="grid grid-cols-[auto_1fr_auto] items-center gap-x-2 gap-y-1 text-xs tabular-nums">
        <li
          v-for="row in comparison"
          :key="row.format"
          class="contents"
          :class="row.format === format ? 'font-medium' : 'text-zinc-500'"
        >
          <span>{{ row.label }}</span>
          <span class="h-1.5">
            <span
              class="block h-full"
              :class="row.format === format ? 'bg-zinc-900 dark:bg-zinc-100' : 'bg-zinc-300 dark:bg-zinc-700'"
              :style="{ width: row.width }"
            />
          </span>
          <span class="text-right">{{ formatMegabytes(row.size) }}</span>
        </li>
      </ul>
      <p v-if="queueSize" class="mt-1.5 text-xs tabular-nums">
        {{ t.guide.queueEstimate }} <span class="font-medium">{{ queueSize }}</span>
      </p>
    </figure>

    <dl class="space-y-2">
      <div>
        <dt class="text-xs text-zinc-500">{{ t.audio.quality }}</dt>
        <dd>{{ guide.quality }}</dd>
      </div>
      <div>
        <dt class="text-xs text-zinc-500">{{ t.guide.bestFor }}</dt>
        <dd>{{ guide.bestFor }}</dd>
      </div>
    </dl>

    <p class="text-xs leading-relaxed text-zinc-500">{{ t.audio.ceiling }}</p>
  </div>
</template>
