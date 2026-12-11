<script setup lang="ts">
import {
  VIDEO_FORMAT_INFO,
  VIDEO_FORMATS,
  VIDEO_QUALITIES,
  VIDEO_QUALITY_LABEL,
  VIDEO_RESOLUTION_LABEL,
  VIDEO_RESOLUTIONS,
  type VideoFormat,
  type VideoQuality,
  type VideoResolution,
} from '@shared/video'
import { computed } from 'vue'
import OptionSection from './ui/OptionSection.vue'
import SegmentedControl from './ui/SegmentedControl.vue'
import VideoGuide from './VideoGuide.vue'

/** Opsi untuk hasil video MP4: codec (atau salin), kualitas, resolusi, dan penjelasan. */
defineProps<{
  disabled: boolean
  /** Perkiraan ukuran file yang belum dikonversi; null = tidak ada. */
  queueSize: string | null
}>()
const format = defineModel<VideoFormat>('format', { required: true })
const quality = defineModel<VideoQuality>('quality', { required: true })
const resolution = defineModel<VideoResolution>('resolution', { required: true })

const FORMAT_OPTIONS = VIDEO_FORMATS.map((value) => ({ value, label: VIDEO_FORMAT_INFO[value].short }))
const QUALITY_OPTIONS = VIDEO_QUALITIES.map((value) => ({ value, label: VIDEO_QUALITY_LABEL[value] }))
const RESOLUTION_OPTIONS = VIDEO_RESOLUTIONS.map((value) => ({ value, label: VIDEO_RESOLUTION_LABEL[value] }))

// Mode salin tidak meng-encode, jadi kualitas & resolusi tidak berlaku.
const encodes = computed(() => format.value !== 'copy')
</script>

<template>
  <OptionSection title="Format video" unit="MP4">
    <SegmentedControl v-model="format" :options="FORMAT_OPTIONS" :disabled="disabled" label="Format video" />
  </OptionSection>

  <template v-if="encodes">
    <OptionSection title="Kualitas" hint="Kecil hemat ruang · Seimbang untuk umum · Tinggi untuk diedit lagi">
      <SegmentedControl v-model="quality" :options="QUALITY_OPTIONS" :disabled="disabled" label="Kualitas video" />
    </OptionSection>

    <OptionSection title="Resolusi" hint="Batas sisi pendek. Video yang lebih kecil tidak diperbesar.">
      <SegmentedControl
        v-model="resolution"
        :options="RESOLUTION_OPTIONS"
        :disabled="disabled"
        label="Resolusi video"
      />
    </OptionSection>
  </template>

  <OptionSection :title="`Tentang ${VIDEO_FORMAT_INFO[format].label}`">
    <VideoGuide :format="format" :queue-size="queueSize" />
  </OptionSection>
</template>
