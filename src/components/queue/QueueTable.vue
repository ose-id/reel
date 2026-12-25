<script setup lang="ts">
import type { QueueEntry } from '@domain/types'
import { t } from '../../i18n'
import BaseButton from '../ui/BaseButton.vue'
import type { RowActions } from './actions'
import { DURATION_CELL, QUEUE_GRID, QUEUE_WIDTH } from './columns'
import QueueRow from './QueueRow.vue'

defineProps<{
  entries: QueueEntry[]
  actions: RowActions
  /** Saat antrian berjalan, item tidak bisa dihapus/ditambah. */
  locked: boolean
  hasFinished: boolean
}>()
const emit = defineEmits<{ add: []; clearFinished: [] }>()
</script>

<template>
  <div class="flex min-h-0 flex-1 flex-col">
    <div class="shrink-0 border-b border-zinc-200 py-1.5 text-xs text-zinc-500 dark:border-zinc-800">
      <div :class="[QUEUE_GRID, QUEUE_WIDTH]">
        <span>{{ t.table.file }}</span>
        <span class="text-right" :class="DURATION_CELL">{{ t.table.duration }}</span>
        <span class="text-right" :title="t.table.resultHint">{{ t.table.result }}</span>
        <span>{{ t.table.status }}</span>
      </div>
    </div>

    <ul class="min-h-0 flex-1 divide-y divide-zinc-100 overflow-y-auto dark:divide-zinc-900">
      <QueueRow
        v-for="entry in entries"
        :key="entry.id"
        :class="QUEUE_WIDTH"
        :entry="entry"
        :actions="actions"
        :locked="locked"
      />
    </ul>

    <div class="shrink-0 border-t border-zinc-200 py-1.5 text-xs text-zinc-500 dark:border-zinc-800">
      <div class="flex items-center gap-4 px-4" :class="QUEUE_WIDTH">
        <BaseButton variant="link" :disabled="locked" title="Ctrl+O" @click="emit('add')">{{ t.table.add }}</BaseButton>
        <BaseButton v-if="hasFinished" variant="link" :disabled="locked" @click="emit('clearFinished')">
          {{ t.table.clearFinished }}
        </BaseButton>
        <span class="ml-auto">{{ t.table.orDrop }}</span>
      </div>
    </div>
  </div>
</template>
