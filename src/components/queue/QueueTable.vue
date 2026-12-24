<script setup lang="ts">
import type { QueueEntry } from '../../composables/useConverter'
import type { RowEstimate } from '../../composables/useQueueEstimates'
import { t } from '../../i18n'
import BaseButton from '../ui/BaseButton.vue'
import { QUEUE_GRID } from './columns'
import QueueRow from './QueueRow.vue'

defineProps<{
  entries: QueueEntry[]
  /** Isi kolom "Hasil" per id entry. */
  estimates: Map<string, RowEstimate>
  /** Saat antrian berjalan, item tidak bisa dihapus/ditambah. */
  locked: boolean
  hasFinished: boolean
}>()
const emit = defineEmits<{ remove: [id: string]; add: []; clearFinished: [] }>()
</script>

<template>
  <div class="flex min-h-0 flex-1 flex-col">
    <div
      class="shrink-0 border-b border-zinc-200 py-1.5 text-xs text-zinc-500 dark:border-zinc-800"
      :class="QUEUE_GRID"
    >
      <span>{{ t.table.file }}</span>
      <span class="text-right">{{ t.table.duration }}</span>
      <span class="text-right" :title="t.table.resultHint">{{ t.table.result }}</span>
      <span>{{ t.table.status }}</span>
    </div>

    <ul class="min-h-0 flex-1 divide-y divide-zinc-100 overflow-y-auto dark:divide-zinc-900">
      <QueueRow
        v-for="entry in entries"
        :key="entry.id"
        :entry="entry"
        :estimate="estimates.get(entry.id)"
        :removable="!locked"
        @remove="emit('remove', $event)"
      />
    </ul>

    <div
      class="flex shrink-0 items-center gap-4 border-t border-zinc-200 px-4 py-1.5 text-xs text-zinc-500 dark:border-zinc-800"
    >
      <BaseButton variant="link" :disabled="locked" @click="emit('add')">{{ t.table.add }}</BaseButton>
      <BaseButton v-if="hasFinished" variant="link" :disabled="locked" @click="emit('clearFinished')">
        {{ t.table.clearFinished }}
      </BaseButton>
      <span class="ml-auto">{{ t.table.orDrop }}</span>
    </div>
  </div>
</template>
