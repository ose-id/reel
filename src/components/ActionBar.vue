<script setup lang="ts">
import { t } from '../i18n'
import BaseButton from './ui/BaseButton.vue'

defineProps<{
  status: string
  /** Ringkasan hasil, mis. "MP3 192 kbps". */
  outputSummary: string
  /** null = simpan di folder file asli. */
  outputDir: string | null
  /** Opsi tidak bisa diubah saat antrian berjalan. */
  running: boolean
  canOpenFolder: boolean
  canCancel: boolean
  canStart: boolean
  /** > 0 jika "Mulai" akan mengulang file yang sudah selesai dengan setelan baru. */
  redoCount: number
  cancelling: boolean
}>()
const saveReport = defineModel<boolean>('saveReport', { required: true })
const emit = defineEmits<{ pickOutputDir: []; resetOutputDir: []; openFolder: []; cancel: []; start: [] }>()
</script>

<template>
  <footer class="shrink-0 border-t border-zinc-200 bg-zinc-50 px-4 py-2 dark:border-zinc-800 dark:bg-zinc-900/50">
    <div class="flex items-center gap-3">
      <p class="shrink-0 font-medium">{{ outputSummary }}</p>
      <p class="flex min-w-0 items-baseline gap-1.5" :title="t.folder.hint">
        <span class="shrink-0 text-zinc-500">{{ t.output.saveTo }}:</span>
        <span class="truncate" :class="outputDir ? 'font-mono text-xs' : ''" :title="outputDir ?? undefined">
          {{ outputDir ?? t.folder.same }}
        </span>
      </p>
      <BaseButton variant="link" class="shrink-0" :disabled="running" @click="emit('pickOutputDir')">
        {{ t.folder.change }}
      </BaseButton>
      <BaseButton v-if="outputDir" variant="link" class="shrink-0" :disabled="running" @click="emit('resetOutputDir')">
        {{ t.folder.reset }}
      </BaseButton>
      <label
        class="ml-auto flex shrink-0 items-center gap-1.5 text-zinc-600 dark:text-zinc-400"
        :title="t.output.reportHint"
      >
        <input v-model="saveReport" type="checkbox" class="size-3.5" :disabled="running">
        {{ t.output.report }}
      </label>
    </div>

    <div class="mt-2 flex items-center gap-2">
      <span class="mr-auto min-w-0 truncate text-zinc-500 tabular-nums" aria-live="polite" :title="status">{{
        status
      }}</span>
      <BaseButton class="shrink-0" :disabled="!canOpenFolder" @click="emit('openFolder')">{{
        t.actions.openFolder
      }}</BaseButton>
      <BaseButton class="shrink-0" :disabled="!canCancel" @click="emit('cancel')">
        {{ cancelling ? t.actions.cancelling : t.actions.cancel }}
      </BaseButton>
      <BaseButton
        variant="primary"
        class="min-w-24 shrink-0"
        :disabled="!canStart"
        :title="t.actions.shortcutHint"
        @click="emit('start')"
      >
        {{ redoCount ? t.actions.again(redoCount) : t.actions.start }}
      </BaseButton>
    </div>
  </footer>
</template>
