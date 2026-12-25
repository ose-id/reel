<script setup lang="ts">
import type { Loudness } from '@domain/audio'
import {
  EDITING_PROFILES,
  encodeSpec,
  isEditingFormat,
  type ScreenFit,
  VIDEO_QUALITIES,
  VIDEO_RESOLUTIONS,
  type VideoDepth,
  type VideoFormat,
  type VideoQuality,
  type VideoResolution,
} from '@domain/video'
import { computed } from 'vue'
import { t } from '../../i18n'
import CheckOption from '../ui/CheckOption.vue'
import Disclosure from '../ui/Disclosure.vue'
import OptionSection from '../ui/OptionSection.vue'
import SegmentedControl from '../ui/SegmentedControl.vue'
import FormatList from './FormatList.vue'
import LoudnessOption from './LoudnessOption.vue'
import ScreenOption from './ScreenOption.vue'
import VideoGuide from './VideoGuide.vue'

/** Opsi untuk hasil video: format, kualitas/profil, resolusi atau ukuran layar, volume, dan penjelasan. */
defineProps<{
  disabled: boolean
  /** Perkiraan ukuran file yang belum dikonversi; null = tidak ada. */
  queueSize: string | null
}>()
const format = defineModel<VideoFormat>('format', { required: true })
const quality = defineModel<VideoQuality>('quality', { required: true })
const resolution = defineModel<VideoResolution>('resolution', { required: true })
const depth = defineModel<VideoDepth>('depth', { required: true })
const doubleRate = defineModel<boolean>('doubleRate', { required: true })
const useGpu = defineModel<boolean>('useGpu', { required: true })
const screenFit = defineModel<ScreenFit>('screenFit', { required: true })
const screenWidth = defineModel<number>('screenWidth', { required: true })
const screenHeight = defineModel<number>('screenHeight', { required: true })
const loudness = defineModel<Loudness>('loudness', { required: true })

const editing = computed(() => isEditingFormat(format.value))
// Mode salin tidak meng-encode, jadi kualitas, resolusi, dan lainnya tidak berlaku.
const encodes = computed(() => format.value !== 'copy')
// DXV hanya punya satu kualitas, dan ukurannya diatur lewat ukuran layar.
const dxv = computed(() => format.value === 'dxv')
const gpuCapable = computed(() => format.value === 'h264' || (format.value === 'h265' && depth.value === '8'))

const qualityOptions = computed(() => {
  const current = format.value
  const labels = isEditingFormat(current) ? EDITING_PROFILES[current] : t.value.video.qualities
  return VIDEO_QUALITIES.map((value) => ({ value, label: labels[value] }))
})
const resolutionOptions = computed(() =>
  VIDEO_RESOLUTIONS.map((value) => ({
    value,
    label: value === 'source' ? t.value.video.sourceResolution : `${value}p`,
  })),
)
const DEPTH_OPTIONS: { value: VideoDepth; label: string }[] = [
  { value: '8', label: '8-bit' },
  { value: '10', label: '10-bit' },
]
const spec = computed(() => encodeSpec(format.value, quality.value, depth.value, useGpu.value && gpuCapable.value))
</script>

<template>
  <OptionSection :title="t.video.formatTitle">
    <FormatList v-model="format" :disabled="disabled" />
    <p v-if="spec" class="mt-1.5 font-mono text-[11px] leading-relaxed text-zinc-500">{{ spec }}</p>
  </OptionSection>

  <template v-if="encodes">
    <ScreenOption
      v-if="dxv"
      v-model:fit="screenFit"
      v-model:width="screenWidth"
      v-model:height="screenHeight"
      :disabled="disabled"
    />

    <OptionSection
      v-if="!dxv"
      :title="editing ? t.video.profileTitle : t.video.qualityTitle"
      :hint="editing ? t.video.profileHint : t.video.qualityHint"
    >
      <SegmentedControl
        v-model="quality"
        :options="qualityOptions"
        :disabled="disabled"
        :label="editing ? t.video.profileTitle : t.video.qualityLabel"
      />
    </OptionSection>

    <OptionSection v-if="format === 'h265'" :title="t.video.depthTitle" :hint="t.video.depthHint">
      <SegmentedControl v-model="depth" :options="DEPTH_OPTIONS" :disabled="disabled" :label="t.video.depthTitle" />
    </OptionSection>

    <OptionSection v-if="!dxv" :title="t.video.resolutionTitle" :hint="t.video.resolutionHint">
      <SegmentedControl
        v-model="resolution"
        :options="resolutionOptions"
        :disabled="disabled"
        :label="t.video.resolutionLabel"
      />
    </OptionSection>

    <div class="space-y-2 border-b border-zinc-200 p-4 dark:border-zinc-800">
      <CheckOption
        v-model="doubleRate"
        :label="t.video.doubleRate"
        :hint="t.video.doubleRateHint"
        :disabled="disabled"
      />
      <CheckOption
        v-if="gpuCapable"
        v-model="useGpu"
        :label="t.video.gpu"
        :hint="t.video.gpuHint"
        :disabled="disabled"
      />
    </div>

    <LoudnessOption v-model="loudness" :disabled="disabled" />
  </template>

  <Disclosure :title="t.guide.about(t.video.formats[format].label)" :more="t.guide.more">
    <VideoGuide :format="format" :queue-size="queueSize" />
  </Disclosure>
</template>
