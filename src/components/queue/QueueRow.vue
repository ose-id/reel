<script setup lang="ts">
import type { JobStatus, QueueEntry } from '@domain/types'
import { computed } from 'vue'
import type { RowEstimate } from '../../composables/useQueueEstimates'
import { t, translateMessage } from '../../i18n'
import { fileName, formatBytes, formatDuration, formatVideoInfo } from '../../utils/format'
import { QUEUE_GRID } from './columns'

const props = defineProps<{
  entry: QueueEntry
  estimateFor: (entry: QueueEntry) => RowEstimate
  removable: boolean
}>()
const emit = defineEmits<{ remove: [id: string] }>()

const STATUS_CLASS: Record<JobStatus, string> = {
  waiting: 'text-zinc-400 dark:text-zinc-500',
  processing: 'text-zinc-900 dark:text-zinc-100',
  done: 'text-emerald-700 dark:text-emerald-400',
  failed: 'text-red-700 dark:text-red-400',
  cancelled: 'text-amber-700 dark:text-amber-400',
}

// Di `computed` milik baris ini: perubahan file lain tidak menggambar ulang baris ini.
const estimate = computed(() => props.estimateFor(props.entry))
const percent = computed(() => Math.round(props.entry.progress * 100))
const isProcessing = computed(() => props.entry.status === 'processing')

// "48,2 MB · 1920×1080 25i · tanpa audio": info yang menentukan hasil konversi.
const details = computed(() => {
  const { size, video, hasAudio } = props.entry
  const { noVideo, noAudio } = t.value.table
  return [formatBytes(size), video ? formatVideoInfo(video) : noVideo, hasAudio ? '' : noAudio]
    .filter(Boolean)
    .join(' · ')
})
</script>

<template>
  <!-- content-visibility: baris di luar layar tidak ditata atau digambar (antrian bisa ribuan file). -->
  <li
    class="group relative items-start py-2 [contain-intrinsic-size:auto_49px] [content-visibility:auto]"
    :class="QUEUE_GRID"
  >
    <div class="min-w-0">
      <p class="truncate" :title="entry.path">{{ entry.name }}</p>
      <p class="truncate text-xs text-zinc-500 tabular-nums">
        {{ details }}
        <span v-if="entry.outputPath" class="font-mono text-[11px]" :title="entry.outputPath">
          → {{ fileName(entry.outputPath) }}
        </span>
      </p>
      <p v-if="entry.error" class="mt-0.5 text-xs break-words text-red-700 select-text dark:text-red-400">
        {{ translateMessage(entry.error) }}
      </p>
      <p v-else-if="entry.note" class="mt-0.5 text-xs break-words text-zinc-600 dark:text-zinc-400">
        {{ translateMessage(entry.note) }}
      </p>
    </div>
    <span class="text-right text-zinc-500 tabular-nums">{{ formatDuration(entry.duration) }}</span>
    <div class="text-right tabular-nums" :title="estimate.actual ? t.table.actual : t.table.estimated">
      <p :class="estimate.actual ? '' : 'text-zinc-600 dark:text-zinc-400'">{{ estimate.size }}</p>
      <p class="text-xs text-zinc-500">{{ estimate.time }}</p>
    </div>
    <span class="tabular-nums" :class="STATUS_CLASS[entry.status]">
      {{ isProcessing ? `${percent}%` : t.status[entry.status] }}
    </span>
    <button
      type="button"
      class="-mt-0.5 size-6 text-zinc-400 opacity-0 group-hover:opacity-100 hover:bg-zinc-100 hover:text-zinc-900 focus-visible:opacity-100 disabled:hidden dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
      :disabled="!removable"
      :aria-label="t.table.removeNamed(entry.name)"
      :title="t.table.remove"
      @click="emit('remove', entry.id)"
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
