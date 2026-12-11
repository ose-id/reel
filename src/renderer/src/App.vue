<script setup lang="ts">
import { AUDIO_FORMAT_INFO } from '@shared/formats'
import { VIDEO_EXTENSIONS } from '@shared/types'
import { VIDEO_FORMAT_INFO, VIDEO_QUALITY_LABEL, VIDEO_RESOLUTION_LABEL } from '@shared/video'
import { computed } from 'vue'
import ActionBar from './components/ActionBar.vue'
import DropOverlay from './components/DropOverlay.vue'
import EmptyState from './components/EmptyState.vue'
import OptionsPanel from './components/OptionsPanel.vue'
import QueueTable from './components/queue/QueueTable.vue'
import ToastStack from './components/ToastStack.vue'
import AppLogo from './components/ui/AppLogo.vue'
import { useConverter } from './composables/useConverter'
import { useFileDrop } from './composables/useFileDrop'
import { useQueueEstimates } from './composables/useQueueEstimates'
import { formatEta } from './utils/format'

const ACCEPTED_FORMATS = VIDEO_EXTENSIONS.map((ext) => ext.slice(1).toUpperCase())
const ACCEPTED_LABEL = ACCEPTED_FORMATS.join(', ')

const converter = useConverter()
const { queue, running, cancelling, adding, options, stats, canStart, openableDir } = converter

const { dragging } = useFileDrop(converter.addPaths, () => running.value)

const outputSummary = computed(() => {
  if (options.kind === 'video') {
    const label = VIDEO_FORMAT_INFO[options.videoFormat].label
    if (options.videoFormat === 'copy') return `${label} (tanpa encode ulang)`
    const quality = VIDEO_QUALITY_LABEL[options.videoQuality].toLowerCase()
    const resolution =
      options.videoResolution === 'source' ? '' : `, ${VIDEO_RESOLUTION_LABEL[options.videoResolution]}`
    return `${label}, ${quality}${resolution}`
  }
  const info = AUDIO_FORMAT_INFO[options.format]
  return info.lossless ? `${info.label}, lossless` : `${info.label} ${options.bitrate} kbps`
})

const {
  rows: estimateRows,
  remainingTotal,
  pendingSize,
} = useQueueEstimates(queue, options, converter.measuredRates, running)

const statusLine = computed(() => {
  const s = stats.value
  const eta = formatEta(remainingTotal.value)
  if (adding.value) {
    const { done, total } = converter.addingProgress.value
    return total > 1 ? `Membaca file ${done}/${total}…` : 'Membaca file…'
  }
  if (s.total === 0) return 'Antrian kosong'
  if (running.value && s.current > 0) return `Memproses ${s.current} dari ${s.total} · sisa ~${eta}`
  const parts = [`${s.total} file`]
  if (s.done) parts.push(`${s.done} selesai`)
  if (s.failed) parts.push(`${s.failed} gagal`)
  if (s.cancelled) parts.push(`${s.cancelled} dibatalkan`)
  if (s.done < s.total) parts.push(`perkiraan ${pendingSize.value}, ~${eta}`)
  return parts.join(' · ')
})
</script>

<template>
  <div class="flex h-full flex-col">
    <header class="flex h-12 shrink-0 items-center gap-2 border-b border-zinc-200 px-4 dark:border-zinc-800">
      <AppLogo class="size-6" />
      <h1 class="font-semibold">Media Converter</h1>
      <span class="text-zinc-500">Video → audio / MP4</span>
    </header>

    <div class="flex min-h-0 flex-1">
      <main class="flex min-w-0 flex-1 flex-col">
        <EmptyState
          v-if="queue.length === 0"
          :accepted-formats="ACCEPTED_FORMATS"
          :output-summary="outputSummary"
          :output-dir="options.outputDir"
          :busy="adding"
          @pick="converter.pickFiles"
        />
        <QueueTable
          v-else
          :entries="queue"
          :estimates="estimateRows"
          :locked="running || adding"
          :has-finished="stats.done > 0"
          @remove="converter.removeEntry"
          @add="converter.pickFiles"
          @clear-finished="converter.clearFinished"
        />
      </main>

      <OptionsPanel
        v-model:kind="options.kind"
        v-model:format="options.format"
        v-model:bitrate="options.bitrate"
        v-model:video-format="options.videoFormat"
        v-model:video-quality="options.videoQuality"
        v-model:video-resolution="options.videoResolution"
        :disabled="running"
        :output-dir="options.outputDir"
        :queue-size="pendingSize"
        @pick-output-dir="converter.pickOutputDir"
        @reset-output-dir="options.outputDir = null"
      />
    </div>

    <ActionBar
      :status="statusLine"
      :can-open-folder="openableDir !== null"
      :can-cancel="running && !cancelling"
      :can-start="canStart"
      :cancelling="cancelling"
      @open-folder="converter.openOutputDir"
      @cancel="converter.cancel"
      @start="converter.start"
    />

    <DropOverlay v-if="dragging" :accepted-label="ACCEPTED_LABEL" :blocked="running" />
    <ToastStack />
  </div>
</template>
