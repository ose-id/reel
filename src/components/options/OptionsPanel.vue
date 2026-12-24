<script setup lang="ts">
import type { AudioBitrate, AudioFormat } from '@domain/audio'
import type { OutputKind } from '@domain/types'
import type { VideoFormat, VideoQuality, VideoResolution } from '@domain/video'
import { computed } from 'vue'
import { t } from '../../i18n'
import BaseButton from '../ui/BaseButton.vue'
import OptionSection from '../ui/OptionSection.vue'
import SegmentedControl from '../ui/SegmentedControl.vue'
import AudioOptions from './AudioOptions.vue'
import VideoOptions from './VideoOptions.vue'

defineProps<{
  disabled: boolean
  /** null = simpan di folder file asli. */
  outputDir: string | null
  /** Perkiraan ukuran file yang belum dikonversi; null = tidak ada. */
  queueSize: string | null
}>()
const kind = defineModel<OutputKind>('kind', { required: true })
const format = defineModel<AudioFormat>('format', { required: true })
const bitrate = defineModel<AudioBitrate>('bitrate', { required: true })
const videoFormat = defineModel<VideoFormat>('videoFormat', { required: true })
const videoQuality = defineModel<VideoQuality>('videoQuality', { required: true })
const videoResolution = defineModel<VideoResolution>('videoResolution', { required: true })
const emit = defineEmits<{ pickOutputDir: []; resetOutputDir: [] }>()

const kindOptions = computed((): { value: OutputKind; label: string }[] => [
  { value: 'audio', label: t.value.kind.audio },
  { value: 'video', label: t.value.kind.video },
])
</script>

<template>
  <aside class="flex w-64 shrink-0 flex-col overflow-y-auto border-l border-zinc-200 dark:border-zinc-800">
    <OptionSection :title="t.kind.title">
      <SegmentedControl v-model="kind" :options="kindOptions" :disabled="disabled" :label="t.kind.label" />
    </OptionSection>

    <AudioOptions
      v-if="kind === 'audio'"
      v-model:format="format"
      v-model:bitrate="bitrate"
      :disabled="disabled"
      :queue-size="queueSize"
    />
    <VideoOptions
      v-else
      v-model:format="videoFormat"
      v-model:quality="videoQuality"
      v-model:resolution="videoResolution"
      :disabled="disabled"
      :queue-size="queueSize"
    />

    <OptionSection :title="t.folder.title" :hint="t.folder.hint">
      <p v-if="outputDir" class="font-mono text-xs break-all" :title="outputDir">{{ outputDir }}</p>
      <p v-else class="text-zinc-500">{{ t.folder.same }}</p>
      <div class="mt-1.5 flex gap-3">
        <BaseButton variant="link" :disabled="disabled" @click="emit('pickOutputDir')">{{
          t.folder.change
        }}</BaseButton>
        <BaseButton v-if="outputDir" variant="link" :disabled="disabled" @click="emit('resetOutputDir')">
          {{ t.folder.reset }}
        </BaseButton>
      </div>
    </OptionSection>
  </aside>
</template>
