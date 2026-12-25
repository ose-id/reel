<script setup lang="ts">
import { computed, ref } from 'vue'
import { t } from '../i18n'
import BaseButton from './ui/BaseButton.vue'
import DotGrid from './ui/DotGrid.vue'
import DropIcon from './ui/DropIcon.vue'

const props = defineProps<{
  /** Format video yang diterima, mis. ['MP4', 'MKV']. */
  acceptedFormats: readonly string[]
  busy: boolean
}>()
const emit = defineEmits<{ pick: [] }>()

/** Format yang paling sering dipakai ada di depan daftar (lihat shared/rules.json). */
const SHOWN_FORMATS = 8
const showAll = ref(false)
const formats = computed(() => (showAll.value ? props.acceptedFormats : props.acceptedFormats.slice(0, SHOWN_FORMATS)))
const hidden = computed(() => props.acceptedFormats.length - SHOWN_FORMATS)
</script>

<template>
  <div class="flex min-h-0 flex-1 p-4">
    <DotGrid class="flex-1 border border-dashed border-zinc-300 dark:border-zinc-700">
      <!-- m-auto (bukan justify-center) agar konten bisa di-scroll tanpa terpotong saat jendela pendek. -->
      <div class="m-auto flex w-full max-w-xl flex-col items-center p-6 text-center">
        <div
          class="flex size-16 items-center justify-center border border-zinc-300 bg-white text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
        >
          <DropIcon class="size-8" :animated="!busy" />
        </div>

        <p class="mt-5 text-xl font-semibold">{{ busy ? t.empty.reading : t.empty.drop }}</p>
        <p class="mt-1 text-zinc-600 dark:text-zinc-400">{{ t.empty.many }}</p>
        <p class="mt-3 text-zinc-500">{{ t.empty.or }}</p>
        <BaseButton variant="primary" class="mt-2" :disabled="busy" title="Ctrl+O" @click="emit('pick')">{{
          t.empty.pick
        }}</BaseButton>

        <ul class="mt-6 flex flex-wrap justify-center gap-1.5" :aria-label="t.empty.accepted">
          <li
            v-for="format in formats"
            :key="format"
            class="border border-zinc-300 bg-white px-1.5 py-0.5 font-mono text-[11px] text-zinc-600 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-400"
          >
            {{ format }}
          </li>
          <li v-if="hidden > 0">
            <BaseButton variant="link" class="px-1 text-xs" :aria-expanded="showAll" @click="showAll = !showAll">
              {{ showAll ? t.empty.fewerFormats : t.empty.moreFormats(hidden) }}
            </BaseButton>
          </li>
        </ul>
      </div>
    </DotGrid>
  </div>
</template>
