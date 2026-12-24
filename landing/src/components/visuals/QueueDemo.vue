<script setup lang="ts">
import { computed, useTemplateRef } from 'vue'
import { useLoop } from '@/composables/useLoop'
import { content } from '@/content'

/** Tiruan antrian yang terus berjalan: file diproses satu per satu lalu mengulang. */
const SECONDS_PER_FILE = 2.4

const list = useTemplateRef<HTMLUListElement>('list')
const files = computed(() => content.value.features.queue.files)
const loop = useLoop(list, SECONDS_PER_FILE * 4, 0.61)

const rows = computed(() => {
  const position = loop.value * files.value.length
  const { done, waiting } = content.value.features.queue
  return files.value.map((name, index) => {
    const percent = Math.round(Math.min(1, Math.max(0, position - index)) * 100)
    const status = percent === 100 ? done : percent === 0 ? waiting : `${percent}%`
    return { name, percent, status }
  })
})
</script>

<template>
  <ul ref="list" class="w-full max-w-2xl divide-y divide-white/10 border border-white/15 bg-white/8 backdrop-blur">
    <li v-for="row in rows" :key="row.name" class="flex items-center gap-3 px-4 py-3 text-sm">
      <span class="min-w-0 flex-1 truncate">{{ row.name }}</span>
      <span class="hidden h-1 w-40 bg-white/15 sm:block">
        <span class="block h-full bg-emerald-300" :style="{ width: `${row.percent}%` }" />
      </span>
      <span class="w-20 text-right tabular-nums" :class="row.percent === 100 ? 'text-emerald-300' : 'text-white/70'">
        {{ row.status }}
      </span>
    </li>
  </ul>
</template>
