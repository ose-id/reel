<script setup lang="ts">
import { VIDEO_EXTENSIONS } from '@domain/types'
import { lossWarnings } from '@domain/warnings'
import { computed } from 'vue'
import ActionBar from './components/ActionBar.vue'
import DropOverlay from './components/DropOverlay.vue'
import EmptyState from './components/EmptyState.vue'
import LanguageSwitch from './components/LanguageSwitch.vue'
import OptionsPanel from './components/options/OptionsPanel.vue'
import type { RowActions } from './components/queue/actions'
import QueueTable from './components/queue/QueueTable.vue'
import ToastStack from './components/ToastStack.vue'
import AppLogo from './components/ui/AppLogo.vue'
import { useConverter } from './composables/useConverter'
import { useFileDrop } from './composables/useFileDrop'
import { useOpenedPaths } from './composables/useOpenedPaths'
import { useQueueEstimates } from './composables/useQueueEstimates'
import { useShortcuts } from './composables/useShortcuts'
import { useStatusText } from './composables/useStatusText'
import { t } from './i18n'

const ACCEPTED_FORMATS = VIDEO_EXTENSIONS.map((ext) => ext.slice(1).toUpperCase())
const ACCEPTED_LABEL = ACCEPTED_FORMATS.join(', ')

const converter = useConverter()
const { queue, running, cancelling, adding, options, stats, redoCount, canStart, openableDir } = converter

const { dragging } = useFileDrop(converter.addPaths)
useOpenedPaths(converter.takeOpened)
useShortcuts({
  add: () => {
    if (!running.value && !adding.value) converter.pickFiles()
  },
  start: converter.start,
})

const { rowEstimate, remainingTotal, pendingSize } = useQueueEstimates(
  queue,
  converter.pending,
  options,
  converter.measuredRates,
  running,
)

const { outputSummary, statusLine } = useStatusText({
  options,
  stats,
  running,
  adding,
  addingProgress: converter.addingProgress,
  remainingTotal,
  pendingSize,
})

const locked = computed(() => running.value || adding.value)
const multiTrack = computed(() => queue.value.some((entry) => entry.tracks.length > 1))

const rowActions: RowActions = {
  estimate: rowEstimate,
  warnings: (entry) => lossWarnings(entry, options),
  remove: converter.removeEntry,
  split: converter.splitEntry,
  setTracks: converter.setTracks,
  applyTracks: converter.applyTracks,
  play: converter.openResult,
  reveal: converter.revealResult,
}
</script>

<template>
  <div class="flex h-full flex-col">
    <header class="flex h-12 shrink-0 items-center gap-2 border-b border-zinc-200 px-4 dark:border-zinc-800">
      <AppLogo class="size-6" />
      <h1 class="font-semibold">Reel</h1>
      <span class="text-zinc-500">{{ t.app.tagline }}</span>
      <LanguageSwitch class="ml-auto" />
    </header>

    <div class="flex min-h-0 flex-1">
      <main class="flex min-w-0 flex-1 flex-col">
        <EmptyState
          v-if="queue.length === 0"
          :accepted-formats="ACCEPTED_FORMATS"
          :busy="adding"
          @pick="converter.pickFiles"
        />
        <QueueTable
          v-else
          :entries="queue"
          :actions="rowActions"
          :locked="locked"
          :has-finished="stats.done > 0"
          @add="converter.pickFiles"
          @clear-finished="converter.clearFinished"
        />
      </main>

      <OptionsPanel
        v-model:kind="options.kind"
        v-model:format="options.format"
        v-model:bitrate="options.bitrate"
        v-model:wav-depth="options.wavDepth"
        v-model:track-mode="options.trackMode"
        v-model:video-format="options.videoFormat"
        v-model:video-quality="options.videoQuality"
        v-model:video-resolution="options.videoResolution"
        v-model:video-depth="options.videoDepth"
        v-model:double-rate="options.doubleRate"
        v-model:use-gpu="options.useGpu"
        v-model:screen-fit="options.screenFit"
        v-model:screen-width="options.screenWidth"
        v-model:screen-height="options.screenHeight"
        v-model:loudness="options.loudness"
        :disabled="running"
        :multi-track="multiTrack"
        :queue-size="pendingSize"
      />
    </div>

    <ActionBar
      v-model:save-report="options.saveReport"
      :status="statusLine"
      :output-summary="outputSummary"
      :output-dir="options.outputDir"
      :running="running"
      :can-open-folder="openableDir !== null"
      :can-cancel="running && !cancelling"
      :can-start="canStart"
      :redo-count="redoCount"
      :cancelling="cancelling"
      @pick-output-dir="converter.pickOutputDir"
      @reset-output-dir="options.outputDir = null"
      @open-folder="converter.openOutputDir"
      @cancel="converter.cancel"
      @start="converter.start"
    />

    <DropOverlay v-if="dragging" :accepted-label="ACCEPTED_LABEL" :blocked="running" />
    <ToastStack />
  </div>
</template>
