<script setup lang="ts">
import { AUDIO_BITRATES, AUDIO_FORMAT_INFO, AUDIO_FORMATS, type AudioBitrate, type AudioFormat } from '@domain/formats'
import { computed } from 'vue'
import { t } from '../i18n'
import FormatGuide from './FormatGuide.vue'
import OptionSection from './ui/OptionSection.vue'
import SegmentedControl from './ui/SegmentedControl.vue'

/** Opsi untuk hasil audio: format, bitrate (lossy saja), dan penjelasan format. */
defineProps<{
  disabled: boolean
  /** Perkiraan ukuran file yang belum dikonversi; null = tidak ada. */
  queueSize: string | null
}>()
const format = defineModel<AudioFormat>('format', { required: true })
const bitrate = defineModel<AudioBitrate>('bitrate', { required: true })

const FORMAT_OPTIONS = AUDIO_FORMATS.map((value) => ({ value, label: AUDIO_FORMAT_INFO[value].label }))
const BITRATE_OPTIONS = AUDIO_BITRATES.map((kbps) => ({ value: kbps, label: String(kbps) }))

const isLossy = computed(() => !AUDIO_FORMAT_INFO[format.value].lossless)
const formatLabel = computed(() => AUDIO_FORMAT_INFO[format.value].label)
</script>

<template>
  <OptionSection :title="t.audio.formatTitle">
    <SegmentedControl v-model="format" :options="FORMAT_OPTIONS" :disabled="disabled" :label="t.audio.formatTitle" />
  </OptionSection>

  <OptionSection v-if="isLossy" :title="t.audio.bitrateTitle" unit="kbps" :hint="t.audio.bitrateHint">
    <SegmentedControl v-model="bitrate" :options="BITRATE_OPTIONS" :disabled="disabled" :label="t.audio.bitrateTitle" />
  </OptionSection>

  <OptionSection :title="t.guide.about(formatLabel)">
    <FormatGuide :format="format" :bitrate="bitrate" :queue-size="queueSize" />
  </OptionSection>
</template>
