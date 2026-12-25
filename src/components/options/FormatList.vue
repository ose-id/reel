<script setup lang="ts">
import type { VideoFormat } from '@domain/video'
import { computed } from 'vue'
import { t } from '../../i18n'

/** Daftar format video dikelompokkan menurut tujuan: nama teknis dulu, artinya di sebelah. */
defineProps<{ disabled: boolean }>()
const model = defineModel<VideoFormat>({ required: true })

const groups = computed(() => {
  const { groups: names, formats } = t.value.video
  const group = (title: string, values: VideoFormat[]) => ({
    title,
    items: values.map((value) => ({ value, ...formats[value] })),
  })
  return [
    group(names.share, ['h264', 'h265']),
    group(names.edit, ['prores', 'dnxhr']),
    group(names.screen, ['dxv']),
    group(names.asIs, ['copy']),
  ]
})
</script>

<template>
  <fieldset class="space-y-2" :disabled="disabled">
    <legend class="sr-only">{{ t.video.formatTitle }}</legend>
    <div v-for="group in groups" :key="group.title">
      <p class="mb-0.5 text-xs text-zinc-500">{{ group.title }}</p>
      <div class="border border-zinc-300 dark:border-zinc-700">
        <label
          v-for="item in group.items"
          :key="item.value"
          class="block px-2 py-1 not-first:border-t not-first:border-zinc-300 has-focus-visible:outline-2 has-focus-visible:outline-zinc-900 has-checked:bg-zinc-900 has-checked:text-white dark:not-first:border-zinc-700 dark:has-focus-visible:outline-zinc-100 dark:has-checked:bg-zinc-100 dark:has-checked:text-zinc-900"
          :class="disabled ? '' : 'hover:bg-zinc-100 dark:hover:bg-zinc-900'"
        >
          <input v-model="model" type="radio" name="video-format" class="sr-only" :value="item.value">
          <span class="font-medium">{{ item.short }}</span>
          <span class="ml-1.5 text-xs opacity-70">{{ item.meaning }}</span>
        </label>
      </div>
    </div>
  </fieldset>
</template>
