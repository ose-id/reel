<script setup lang="ts">
import type { AudioBitrate, AudioFormat, Loudness, WavDepth } from '@domain/audio'
import type { OutputKind, TrackMode } from '@domain/types'
import type { ScreenFit, VideoDepth, VideoFormat, VideoQuality, VideoResolution } from '@domain/video'
import { computed } from 'vue'
import { t } from '../../i18n'
import OptionSection from '../ui/OptionSection.vue'
import SegmentedControl from '../ui/SegmentedControl.vue'
import AudioOptions from './AudioOptions.vue'
import VideoOptions from './VideoOptions.vue'

defineProps<{
  disabled: boolean
  /** Ada file di antrian dengan lebih dari satu trek audio terpilih. */
  multiTrack: boolean
  /** Perkiraan ukuran file yang belum dikonversi; null = tidak ada. */
  queueSize: string | null
}>()
const kind = defineModel<OutputKind>('kind', { required: true })
const format = defineModel<AudioFormat>('format', { required: true })
const bitrate = defineModel<AudioBitrate>('bitrate', { required: true })
const wavDepth = defineModel<WavDepth>('wavDepth', { required: true })
const trackMode = defineModel<TrackMode>('trackMode', { required: true })
const videoFormat = defineModel<VideoFormat>('videoFormat', { required: true })
const videoQuality = defineModel<VideoQuality>('videoQuality', { required: true })
const videoResolution = defineModel<VideoResolution>('videoResolution', { required: true })
const videoDepth = defineModel<VideoDepth>('videoDepth', { required: true })
const doubleRate = defineModel<boolean>('doubleRate', { required: true })
const useGpu = defineModel<boolean>('useGpu', { required: true })
const screenFit = defineModel<ScreenFit>('screenFit', { required: true })
const screenWidth = defineModel<number>('screenWidth', { required: true })
const screenHeight = defineModel<number>('screenHeight', { required: true })
const loudness = defineModel<Loudness>('loudness', { required: true })

const kindOptions = computed((): { value: OutputKind; label: string }[] => [
  { value: 'audio', label: t.value.kind.audio },
  { value: 'video', label: t.value.kind.video },
])
const trackOptions = computed((): { value: TrackMode; label: string }[] => [
  { value: 'mix', label: t.value.tracks.mix },
  { value: 'split', label: t.value.tracks.split },
])
const trackHint = computed(() => {
  const { tracks } = t.value
  if (trackMode.value === 'mix') return tracks.mixHint
  return kind.value === 'audio' ? tracks.splitAudioHint : tracks.splitVideoHint
})
</script>

<template>
  <aside
    class="relative flex w-64 shrink-0 flex-col overflow-y-auto border-l border-zinc-200 lg:w-72 2xl:w-80 dark:border-zinc-800"
  >
    <OptionSection :title="t.kind.title">
      <SegmentedControl v-model="kind" :options="kindOptions" :disabled="disabled" :label="t.kind.label" />
    </OptionSection>

    <OptionSection v-if="multiTrack" :title="t.tracks.title" :hint="trackHint">
      <SegmentedControl v-model="trackMode" :options="trackOptions" :disabled="disabled" :label="t.tracks.title" />
    </OptionSection>

    <AudioOptions
      v-if="kind === 'audio'"
      v-model:format="format"
      v-model:bitrate="bitrate"
      v-model:wav-depth="wavDepth"
      v-model:loudness="loudness"
      :disabled="disabled"
      :queue-size="queueSize"
    />
    <VideoOptions
      v-else
      v-model:format="videoFormat"
      v-model:quality="videoQuality"
      v-model:resolution="videoResolution"
      v-model:depth="videoDepth"
      v-model:double-rate="doubleRate"
      v-model:use-gpu="useGpu"
      v-model:screen-fit="screenFit"
      v-model:screen-width="screenWidth"
      v-model:screen-height="screenHeight"
      v-model:loudness="loudness"
      :disabled="disabled"
      :queue-size="queueSize"
    />
  </aside>
</template>
