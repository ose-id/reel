<script setup lang="ts">
import type { VideoFormat } from '@shared/video'
import { computed } from 'vue'

/** Penjelasan format video terpilih, agar pengguna tahu kapan memakai yang mana. */
const props = defineProps<{
  format: VideoFormat
  /** Perkiraan ukuran file yang belum dikonversi (sudah diformat); null = tidak ada. */
  queueSize: string | null
}>()

const GUIDE: Record<VideoFormat, { how: string; bestFor: string }> = {
  h264: {
    how: 'Encode ulang ke H.264. Rekaman interlaced (camcorder 1080i, DV) dirapikan dan video HDR iPhone diubah ke warna standar.',
    bestFor: 'Semua perangkat: HP, TV, WhatsApp, YouTube, editor video.',
  },
  h265: {
    how: 'Encode ulang ke H.265 (HEVC): ±40% lebih kecil dari H.264 di kualitas setara, tapi ±3× lebih lama.',
    bestFor: 'Arsip hemat ruang, HP dan TV baru. Windows lama butuh codec HEVC untuk memutarnya.',
  },
  copy: {
    how: 'Tanpa encode ulang: hanya pindah ke wadah MP4, jadi sangat cepat dan gambar sama persis. Video selain H.264/H.265 (MPEG-2, DV, WMV) otomatis di-encode H.264.',
    bestFor:
      'File kamera (MTS, M2TS, MOV, MKV) yang ingin dibuka di HP atau editor. Rekaman interlaced tetap interlaced; pilih H.264 untuk merapikannya.',
  },
}

const guide = computed(() => GUIDE[props.format])
</script>

<template>
  <div class="space-y-3">
    <dl class="space-y-2">
      <div>
        <dt class="text-xs text-zinc-500">Cara kerja</dt>
        <dd>{{ guide.how }}</dd>
      </div>
      <div>
        <dt class="text-xs text-zinc-500">Cocok untuk</dt>
        <dd>{{ guide.bestFor }}</dd>
      </div>
    </dl>

    <p v-if="queueSize" class="text-xs tabular-nums">
      Perkiraan untuk antrian ini: <span class="font-medium">{{ queueSize }}</span>
    </p>

    <p v-if="format !== 'copy'" class="text-xs leading-relaxed text-zinc-500">
      Ukuran hasil encode hanya perkiraan kasar, tergantung gerakan dan noise di video. Video yang sudah kecil (mis.
      dari WhatsApp) bisa jadi lebih besar.
    </p>
  </div>
</template>
