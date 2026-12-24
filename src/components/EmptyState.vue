<script setup lang="ts">
import { computed } from 'vue'
import { t } from '../i18n'
import BaseButton from './ui/BaseButton.vue'
import DotGrid from './ui/DotGrid.vue'
import DropIcon from './ui/DropIcon.vue'

const props = defineProps<{
  /** Format video yang diterima, mis. ['MP4', 'MKV']. */
  acceptedFormats: readonly string[]
  /** Ringkasan hasil konversi, mis. "MP3 192 kbps". */
  outputSummary: string
  outputDir: string | null
  busy: boolean
}>()
const emit = defineEmits<{ pick: [] }>()

const steps = computed(() => {
  const { empty } = t.value
  return [
    { title: empty.addTitle, detail: empty.addDetail },
    { title: empty.formatTitle, detail: empty.formatDetail(props.outputSummary) },
    { title: empty.startTitle, detail: empty.startDetail(props.outputDir) },
  ]
})
</script>

<template>
  <div class="flex flex-1 p-4">
    <DotGrid class="flex-1 border border-dashed border-zinc-300 dark:border-zinc-700">
      <!-- m-auto (bukan justify-center) agar konten bisa di-scroll tanpa terpotong saat jendela pendek. -->
      <div class="m-auto flex w-full flex-col items-center p-6">
        <div
          class="flex size-16 items-center justify-center border border-zinc-300 bg-white text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
        >
          <DropIcon class="size-8" :animated="!busy" />
        </div>

        <p class="mt-5 text-xl font-semibold">{{ busy ? t.empty.reading : t.empty.drop }}</p>
        <p class="mt-1 text-zinc-600 dark:text-zinc-400">{{ t.empty.or }}</p>
        <BaseButton variant="primary" class="mt-2" :disabled="busy" @click="emit('pick')">{{
          t.empty.pick
        }}</BaseButton>

        <ul class="mt-5 flex flex-wrap justify-center gap-1.5" :aria-label="t.empty.accepted">
          <li
            v-for="format in acceptedFormats"
            :key="format"
            class="border border-zinc-300 bg-white px-1.5 py-0.5 font-mono text-[11px] text-zinc-600 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-400"
          >
            {{ format }}
          </li>
        </ul>

        <ol
          class="mt-8 grid w-full max-w-2xl grid-cols-3 border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-950"
        >
          <li
            v-for="(step, index) in steps"
            :key="step.title"
            class="p-3 not-first:border-l not-first:border-zinc-200 dark:not-first:border-zinc-800"
          >
            <p class="flex items-baseline gap-2 font-medium">
              <span class="font-mono text-xs text-zinc-400">{{ index + 1 }}</span>
              {{ step.title }}
            </p>
            <p class="mt-0.5 pl-5 text-xs leading-relaxed break-words text-zinc-500">{{ step.detail }}</p>
          </li>
        </ol>
      </div>
    </DotGrid>
  </div>
</template>
