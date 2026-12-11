<script setup lang="ts">
import {
  AUDIO_FORMAT_INFO,
  AUDIO_FORMATS,
  type AudioBitrate,
  type AudioFormat,
  estimateOutputSize,
} from '@shared/formats'
import { computed } from 'vue'
import { formatMegabytes } from '../utils/format'

/** Penjelasan format terpilih + perbandingan ukuran semua format, agar pengguna bisa memilih dengan sadar. */
const props = defineProps<{
  format: AudioFormat
  bitrate: AudioBitrate
  /** Perkiraan ukuran file yang belum dikonversi (sudah diformat); null = tidak ada. */
  queueSize: string | null
}>()

const GUIDE: Record<AudioFormat, { quality: string; bestFor: string }> = {
  mp3: {
    quality: 'Lossy: sebagian detail suara dibuang agar kecil. Di 192 kbps sulit dibedakan dari aslinya.',
    bestFor: 'Semua perangkat: HP, mobil, speaker, player lama.',
  },
  m4a: {
    quality: 'Lossy (AAC), lebih efisien dari MP3: di bitrate yang sama suaranya sedikit lebih jernih.',
    bestFor: 'HP, iPhone, iTunes, dan player modern.',
  },
  wav: {
    quality:
      'Tanpa kompresi: PCM 16-bit, maks. stereo 48 kHz (audio 5.1 di-downmix) agar bisa dibuka semua software. Audio lebih dari ±6 jam disimpan sebagai RF64 (WAV besar).',
    bestFor: 'Editing audio, burning CD, software lama.',
  },
  flac: {
    quality: 'Lossless: dikompres tanpa membuang data. Menyimpan audio asli apa adanya, termasuk 5.1 dan hi-res.',
    bestFor: 'Arsip hemat ruang. Tidak semua player/mobil mendukung.',
  },
}

const SECONDS_PER_MINUTE = 60

const guide = computed(() => GUIDE[props.format])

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
      <figcaption class="mb-1.5 text-xs text-zinc-500">Ukuran per menit audio (MB)</figcaption>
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
        Perkiraan untuk antrian ini: <span class="font-medium">{{ queueSize }}</span>
      </p>
    </figure>

    <dl class="space-y-2">
      <div>
        <dt class="text-xs text-zinc-500">Kualitas</dt>
        <dd>{{ guide.quality }}</dd>
      </div>
      <div>
        <dt class="text-xs text-zinc-500">Cocok untuk</dt>
        <dd>{{ guide.bestFor }}</dd>
      </div>
    </dl>

    <p class="text-xs leading-relaxed text-zinc-500">
      Kualitas tidak bisa melebihi audio di video asli (umumnya AAC 128–256 kbps). WAV dan FLAC menjaga kualitas itu
      tanpa menurunkannya lagi, bukan menambahnya.
    </p>
  </div>
</template>
