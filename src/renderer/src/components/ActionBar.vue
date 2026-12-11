<script setup lang="ts">
import BaseButton from './ui/BaseButton.vue'

defineProps<{
  status: string
  canOpenFolder: boolean
  canCancel: boolean
  canStart: boolean
  cancelling: boolean
}>()
const emit = defineEmits<{ openFolder: []; cancel: []; start: [] }>()
</script>

<template>
  <footer
    class="flex h-12 shrink-0 items-center gap-2 border-t border-zinc-200 bg-zinc-50 px-4 dark:border-zinc-800 dark:bg-zinc-900/50"
  >
    <span class="mr-auto text-zinc-500 tabular-nums" aria-live="polite">{{ status }}</span>
    <BaseButton :disabled="!canOpenFolder" @click="emit('openFolder')">Buka folder output</BaseButton>
    <BaseButton :disabled="!canCancel" @click="emit('cancel')">
      {{ cancelling ? 'Membatalkan…' : 'Batalkan' }}
    </BaseButton>
    <BaseButton variant="primary" :disabled="!canStart" @click="emit('start')">Mulai</BaseButton>
  </footer>
</template>
