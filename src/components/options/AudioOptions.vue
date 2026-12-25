<script setup lang="ts">
import {
  AUDIO_BITRATES,
  AUDIO_FORMAT_INFO,
  AUDIO_FORMATS,
  type AudioBitrate,
  type AudioFormat,
  type Loudness,
  type WavDepth,
} from '@domain/audio'
import { computed } from 'vue'
import { t } from '../../i18n'
import Disclosure from '../ui/Disclosure.vue'
import OptionSection from '../ui/OptionSection.vue'
import SegmentedControl from '../ui/SegmentedControl.vue'
import AudioGuide from './AudioGuide.vue'
import LoudnessOption from './LoudnessOption.vue'

/** Opsi untuk hasil audio: format, bitrate (lossy) atau kedalaman bit (WAV), dan penjelasan. */
defineProps<{
  disabled: boolean
  /** Perkiraan ukuran file yang belum dikonversi; null = tidak ada. */
  queueSize: string | null
}>()
const format = defineModel<AudioFormat>('format', { required: true })
const bitrate = defineModel<AudioBitrate>('bitrate', { required: true })
const wavDepth = defineModel<WavDepth>('wavDepth', { required: true })
const loudness = defineModel<Loudness>('loudness', { required: true })

const FORMAT_OPTIONS = AUDIO_FORMATS.map((value) => ({ value, label: AUDIO_FORMAT_INFO[value].label }))
const BITRATE_OPTIONS = AUDIO_BITRATES.map((kbps) => ({ value: kbps, label: String(kbps) }))
const DEPTH_OPTIONS: { value: WavDepth; label: string }[] = [
  { value: '16', label: '16-bit' },
  { value: '24', label: '24-bit' },
]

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

  <OptionSection v-if="format === 'wav'" :title="t.audio.depthTitle" :hint="t.audio.depthHint">
    <SegmentedControl v-model="wavDepth" :options="DEPTH_OPTIONS" :disabled="disabled" :label="t.audio.depthTitle" />
  </OptionSection>

  <LoudnessOption v-model="loudness" :disabled="disabled" />

  <Disclosure :title="t.guide.about(formatLabel)" :more="t.guide.more">
    <AudioGuide :format="format" :bitrate="bitrate" :queue-size="queueSize" />
  </Disclosure>
</template>
