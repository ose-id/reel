<script setup lang="ts">
import type { AudioBitrate, AudioFormat } from '@shared/formats'
import type { OutputKind } from '@shared/types'
import type { VideoFormat, VideoQuality, VideoResolution } from '@shared/video'
import AudioOptions from './AudioOptions.vue'
import BaseButton from './ui/BaseButton.vue'
import OptionSection from './ui/OptionSection.vue'
import SegmentedControl from './ui/SegmentedControl.vue'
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

const KIND_OPTIONS: { value: OutputKind; label: string }[] = [
  { value: 'audio', label: 'Audio' },
  { value: 'video', label: 'Video' },
]
</script>

<template>
  <aside class="flex w-64 shrink-0 flex-col overflow-y-auto border-l border-zinc-200 dark:border-zinc-800">
    <OptionSection title="Jadikan">
      <SegmentedControl v-model="kind" :options="KIND_OPTIONS" :disabled="disabled" label="Jenis hasil" />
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

    <OptionSection
      title="Folder output"
      hint="File yang sudah ada tidak ditimpa. Nama bentrok diberi akhiran (1), (2), dst."
    >
      <p v-if="outputDir" class="font-mono text-xs break-all" :title="outputDir">{{ outputDir }}</p>
      <p v-else class="text-zinc-500">Sama dengan file asli</p>
      <div class="mt-1.5 flex gap-3">
        <BaseButton variant="link" :disabled="disabled" @click="emit('pickOutputDir')">Ubah…</BaseButton>
        <BaseButton v-if="outputDir" variant="link" :disabled="disabled" @click="emit('resetOutputDir')">
          Reset
        </BaseButton>
      </div>
    </OptionSection>
  </aside>
</template>
