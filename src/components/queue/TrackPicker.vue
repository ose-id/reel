<script setup lang="ts">
import type { AudioTrackInfo } from '@domain/types'
import { computed, ref } from 'vue'
import { t } from '../../i18n'
import { formatAudioTrack } from '../../utils/format'
import BaseButton from '../ui/BaseButton.vue'

/** Memilih trek audio satu file (kamera pro merekam 4–8 trek). */
const props = defineProps<{
  tracks: AudioTrackInfo[]
  /** Nomor trek terpilih; kosong = trek pertama saja. */
  selected: number[]
  disabled: boolean
}>()
const emit = defineEmits<{ change: [tracks: number[]]; applyAll: [tracks: number[]] }>()

const open = ref(false)
const chosen = computed(() => (props.selected.length ? props.selected : [0]))

const summary = computed(() => {
  const total = props.tracks.length
  const { table } = t.value
  if (chosen.value.length === total) return table.trackAll(total)
  if (chosen.value.length === 1 && chosen.value[0] === 0) return table.trackFirst(total)
  return table.trackSome(chosen.value.map((index) => index + 1).join(', '), total)
})

function toggle(index: number): void {
  const next = chosen.value.includes(index)
    ? chosen.value.filter((value) => value !== index)
    : [...chosen.value, index].sort((a, b) => a - b)
  // Minimal satu trek.
  if (next.length) emit('change', next)
}
</script>

<template>
  <div :class="open ? 'basis-full' : ''">
    <BaseButton variant="link" class="text-left" :aria-expanded="open" @click="open = !open">
      {{ summary }} <span aria-hidden="true">{{ open ? '▴' : '▾' }}</span>
    </BaseButton>
    <fieldset v-if="open" class="mt-1 border border-zinc-200 p-2 dark:border-zinc-800" :disabled="disabled">
      <legend class="sr-only">{{ summary }}</legend>
      <label v-for="(track, index) in tracks" :key="index" class="flex items-center gap-2 py-0.5">
        <input type="checkbox" class="size-3.5" :checked="chosen.includes(index)" @change="toggle(index)">
        <span class="text-zinc-900 dark:text-zinc-100">{{ t.table.trackName(index + 1) }}</span>
        <span>{{ formatAudioTrack(track) }}</span>
        <span v-if="track.label" class="truncate">· {{ track.label }}</span>
      </label>
      <div class="mt-1 flex flex-wrap gap-3">
        <BaseButton
          variant="link"
          @click="
            emit(
              'change',
              tracks.map((_, index) => index),
            )
          "
        >
          {{ t.table.allTracks }}
        </BaseButton>
        <BaseButton variant="link" @click="emit('change', [0])">{{ t.table.firstTrack }}</BaseButton>
        <BaseButton variant="link" @click="emit('applyAll', [...chosen])">
          {{ t.table.applyTracks(tracks.length) }}
        </BaseButton>
      </div>
    </fieldset>
  </div>
</template>
