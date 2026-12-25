<script setup lang="ts">
import type { JobStatus, QueueEntry } from '@domain/types'
import type { Warning } from '@domain/warnings'
import { computed } from 'vue'
import { t, translateMessage } from '../../i18n'
import { fileName, formatAudioTrack, formatBytes, formatDuration, formatVideoSource } from '../../utils/format'
import BaseButton from '../ui/BaseButton.vue'
import type { RowActions } from './actions'
import { DURATION_CELL, QUEUE_GRID } from './columns'
import TrackPicker from './TrackPicker.vue'

const props = defineProps<{
  entry: QueueEntry
  actions: RowActions
  /** Saat antrian berjalan atau file sedang dibaca, baris tidak bisa diubah. */
  locked: boolean
}>()

const STATUS_CLASS: Record<JobStatus, string> = {
  waiting: 'text-zinc-400 dark:text-zinc-500',
  processing: 'text-zinc-900 dark:text-zinc-100',
  done: 'text-emerald-700 dark:text-emerald-400',
  failed: 'text-red-700 dark:text-red-400',
  cancelled: 'text-amber-700 dark:text-amber-400',
}

// Di `computed` milik baris ini: perubahan file lain tidak menggambar ulang baris ini.
const estimate = computed(() => props.actions.estimate(props.entry))
const percent = computed(() => Math.round(props.entry.progress * 100))
const isProcessing = computed(() => props.entry.status === 'processing')

// "48,2 MB · H.264 1920×1080 25i · 4:2:0 8-bit · AC-3 5.1 48 kHz": info sumber selengkapnya.
const details = computed(() => {
  const { size, video, audioTracks } = props.entry
  const { noVideo, noAudio } = t.value.table
  const [audio] = audioTracks
  return [
    formatBytes(size),
    video ? formatVideoSource(video) : noVideo,
    audio ? formatAudioTrack(audio) : noAudio,
  ].join(' · ')
})

function warningText(warning: Warning): string {
  const text = t.value.warnings
  if (warning.code === 'bitDepth') return text.bitDepth(warning.from, warning.to)
  if (warning.code === 'chroma') return text.chroma(warning.from, warning.to)
  if (warning.code === 'tracks') return text.tracks(warning.count)
  return text[warning.code]()
}

// Setelah selesai, hasilnya sudah jadi; peringatan hanya berguna sebelum itu.
const warnings = computed(() =>
  props.entry.status === 'done' ? '' : props.actions.warnings(props.entry).map(warningText).join(' · '),
)
</script>

<template>
  <!-- content-visibility: baris di luar layar tidak ditata atau digambar (antrian bisa ribuan file). -->
  <li
    class="group relative items-start py-2 [contain-intrinsic-size:auto_49px] [content-visibility:auto]"
    :class="QUEUE_GRID"
  >
    <div class="min-w-0">
      <p class="truncate" :title="entry.path">{{ entry.name }}</p>
      <p class="text-xs break-words text-zinc-500 tabular-nums lg:truncate" :title="details">
        <span class="lg:hidden">{{ formatDuration(entry.duration) }} · </span>{{ details }}
      </p>

      <div
        v-if="entry.chunks || entry.audioTracks.length > 1 || warnings"
        class="flex flex-wrap items-start gap-x-3 text-xs text-zinc-500"
      >
        <p v-if="entry.chunks">
          {{ t.table.joined(entry.chunks.length) }} ·
          <BaseButton variant="link" :disabled="locked" @click="actions.split(entry.id)">
            {{ t.table.separate }}
          </BaseButton>
        </p>
        <TrackPicker
          v-if="entry.audioTracks.length > 1"
          :tracks="entry.audioTracks"
          :selected="entry.tracks"
          :disabled="locked"
          @change="actions.setTracks(entry.id, $event)"
          @apply-all="actions.applyTracks($event, entry.audioTracks.length)"
        />
        <p v-if="warnings" class="min-w-0 break-words text-amber-700 dark:text-amber-400">{{ warnings }}</p>
      </div>

      <p v-if="entry.outputPath" class="flex items-baseline gap-3 text-xs text-zinc-500">
        <span class="min-w-0 truncate font-mono text-[11px]" :title="entry.outputPath">
          → {{ fileName(entry.outputPath) }}
        </span>
        <span v-if="entry.outputCount" class="shrink-0">{{ t.table.outputs(entry.outputCount) }}</span>
        <template v-if="entry.status === 'done'">
          <BaseButton variant="link" class="shrink-0" @click="actions.play(entry.outputPath)">
            {{ t.table.play }}
          </BaseButton>
          <BaseButton variant="link" class="shrink-0" @click="actions.reveal(entry.outputPath)">
            {{ t.table.reveal }}
          </BaseButton>
        </template>
      </p>
      <p v-if="entry.error" class="mt-0.5 text-xs break-words text-red-700 select-text dark:text-red-400">
        {{ translateMessage(entry.error) }}
      </p>
      <p v-else-if="entry.note" class="mt-0.5 text-xs break-words text-zinc-600 dark:text-zinc-400">
        {{ translateMessage(entry.note) }}
      </p>
    </div>
    <span class="text-right text-zinc-500 tabular-nums" :class="DURATION_CELL">{{
      formatDuration(entry.duration)
    }}</span>
    <div class="text-right tabular-nums" :title="estimate.actual ? t.table.actual : t.table.estimated">
      <p :class="estimate.actual ? '' : 'text-zinc-600 dark:text-zinc-400'">{{ estimate.size }}</p>
      <p class="text-xs text-zinc-500">{{ estimate.time }}</p>
    </div>
    <span class="tabular-nums" :class="STATUS_CLASS[entry.status]">
      {{ isProcessing ? `${percent}%` : t.status[entry.status] }}
    </span>
    <button
      type="button"
      class="-mt-0.5 size-6 text-zinc-400 opacity-0 group-focus-within:opacity-100 group-hover:opacity-100 hover:bg-zinc-100 hover:text-zinc-900 focus-visible:opacity-100 disabled:hidden dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
      :disabled="locked"
      :aria-label="t.table.removeNamed(entry.name)"
      :title="t.table.remove"
      @click="actions.remove(entry.id)"
    >
      ×
    </button>
    <div
      v-if="isProcessing"
      class="absolute inset-x-0 bottom-0 h-0.5"
      role="progressbar"
      :aria-valuenow="percent"
      aria-valuemin="0"
      aria-valuemax="100"
      :aria-label="t.table.progressOf(entry.name)"
    >
      <div
        class="h-full bg-zinc-900 transition-[width] duration-200 dark:bg-zinc-100"
        :style="{ width: `${percent}%` }"
      />
    </div>
  </li>
</template>
