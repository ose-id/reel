<script setup lang="ts">
import { VIDEO_EXTENSIONS } from '@domain/types'
import ActionBar from './components/ActionBar.vue'
import DropOverlay from './components/DropOverlay.vue'
import EmptyState from './components/EmptyState.vue'
import LanguageSwitch from './components/LanguageSwitch.vue'
import OptionsPanel from './components/options/OptionsPanel.vue'
import QueueTable from './components/queue/QueueTable.vue'
import ToastStack from './components/ToastStack.vue'
import AppLogo from './components/ui/AppLogo.vue'
import { useConverter } from './composables/useConverter'
import { useFileDrop } from './composables/useFileDrop'
import { useQueueEstimates } from './composables/useQueueEstimates'
import { useStatusText } from './composables/useStatusText'
import { t } from './i18n'

const ACCEPTED_FORMATS = VIDEO_EXTENSIONS.map((ext) => ext.slice(1).toUpperCase())
const ACCEPTED_LABEL = ACCEPTED_FORMATS.join(', ')

const converter = useConverter()
const { queue, running, cancelling, adding, options, stats, canStart, openableDir } = converter

const { dragging } = useFileDrop(converter.addPaths)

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
          :output-summary="outputSummary"
          :output-dir="options.outputDir"
          :busy="adding"
          @pick="converter.pickFiles"
        />
        <QueueTable
          v-else
          :entries="queue"
          :estimate-for="rowEstimate"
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
