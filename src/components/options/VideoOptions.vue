<script setup lang="ts">
import {
  VIDEO_FORMATS,
  VIDEO_QUALITIES,
  VIDEO_RESOLUTIONS,
  type VideoFormat,
  type VideoQuality,
  type VideoResolution,
} from '@domain/video'
import { computed } from 'vue'
import { t } from '../../i18n'
import OptionSection from '../ui/OptionSection.vue'
import SegmentedControl from '../ui/SegmentedControl.vue'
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

const formatOptions = computed(() =>
  VIDEO_FORMATS.map((value) => ({ value, label: t.value.video.formats[value].short })),
)
const qualityOptions = computed(() =>
  VIDEO_QUALITIES.map((value) => ({ value, label: t.value.video.qualities[value] })),
)
const resolutionOptions = computed(() =>
  VIDEO_RESOLUTIONS.map((value) => ({
    value,
    label: value === 'source' ? t.value.video.sourceResolution : `${value}p`,
  })),
)

// Mode salin tidak meng-encode, jadi kualitas & resolusi tidak berlaku.
const encodes = computed(() => format.value !== 'copy')
</script>

<template>
  <OptionSection :title="t.video.formatTitle" unit="MP4">
    <SegmentedControl v-model="format" :options="formatOptions" :disabled="disabled" :label="t.video.formatTitle" />
  </OptionSection>

  <template v-if="encodes">
    <OptionSection :title="t.video.qualityTitle" :hint="t.video.qualityHint">
      <SegmentedControl
        v-model="quality"
        :options="qualityOptions"
        :disabled="disabled"
        :label="t.video.qualityLabel"
      />
    </OptionSection>

    <OptionSection :title="t.video.resolutionTitle" :hint="t.video.resolutionHint">
      <SegmentedControl
        v-model="resolution"
        :options="resolutionOptions"
        :disabled="disabled"
        :label="t.video.resolutionLabel"
      />
    </OptionSection>
  </template>

  <OptionSection :title="t.guide.about(t.video.formats[format].label)">
    <VideoGuide :format="format" :queue-size="queueSize" />
  </OptionSection>
</template>
