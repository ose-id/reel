<script setup lang="ts">
import { isScreenSide, SCREEN_FITS, SCREEN_LIMITS, type ScreenFit } from '@domain/video'
import { computed } from 'vue'
import { t } from '../../i18n'
import OptionSection from '../ui/OptionSection.vue'
import SegmentedControl from '../ui/SegmentedControl.vue'

/** Ukuran layar acara: ukuran sumber, atau lebar × tinggi dengan cara menempatkan gambar. */
defineProps<{ disabled: boolean }>()
const fit = defineModel<ScreenFit>('fit', { required: true })
const width = defineModel<number>('width', { required: true })
const height = defineModel<number>('height', { required: true })

const fitOptions = computed(() => SCREEN_FITS.map((value) => ({ value, label: t.value.screen.fits[value] })))
const sides = computed(() => [
  { label: t.value.screen.width, model: width },
  { label: t.value.screen.height, model: height },
])

/** Selagi mengetik, nilai dipakai begitu sah; angka setengah jadi (mis. "1") diabaikan. */
function type(model: typeof width, event: Event): void {
  const value = (event.target as HTMLInputElement).valueAsNumber
  if (isScreenSide(value)) model.value = value
}

/** Selesai mengetik: angka di luar batas dibawa ke batas, kosong kembali ke nilai terakhir. */
function commit(model: typeof width, event: Event): void {
  const input = event.target as HTMLInputElement
  const value = Math.round(input.valueAsNumber)
  const next = Number.isFinite(value) ? Math.min(Math.max(value, SCREEN_LIMITS.min), SCREEN_LIMITS.max) : model.value
  model.value = next
  // Nilai model dari induk baru terbaca setelah render, jadi kotaknya diisi langsung.
  input.value = String(next)
}
</script>

<template>
  <OptionSection :title="t.screen.title" :hint="t.screen.hints[fit]">
    <SegmentedControl v-model="fit" :options="fitOptions" :disabled="disabled" :label="t.screen.title" />
    <div v-if="fit !== 'source'" class="mt-1.5 flex gap-2">
      <label v-for="side in sides" :key="side.label" class="flex-1">
        <span class="text-xs text-zinc-500">{{ side.label }}</span>
        <input
          type="number"
          inputmode="numeric"
          :min="SCREEN_LIMITS.min"
          :max="SCREEN_LIMITS.max"
          :value="side.model.value"
          :disabled="disabled"
          class="w-full border border-zinc-300 bg-transparent px-2 py-1 tabular-nums disabled:cursor-not-allowed disabled:opacity-60 dark:border-zinc-700"
          @input="type(side.model, $event)"
          @change="commit(side.model, $event)"
        >
      </label>
    </div>
  </OptionSection>
</template>
