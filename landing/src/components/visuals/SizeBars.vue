<script setup lang="ts">
import { computed } from 'vue'
import type { SizeRow } from '@/utils/sizeEstimates'
import { formatRange } from '@/utils/sizeEstimates'

/** Grafik batang ukuran file: bagian penuh = perkiraan terkecil, bagian pudar = sampai terbesar. */
const props = defineProps<{ title: string; rows: SizeRow[] }>()

const largest = computed(() => Math.max(...props.rows.map((row) => row.size.max)))
</script>

<template>
  <figure>
    <figcaption class="border-b border-ink pb-3 text-xl font-semibold">{{ title }}</figcaption>
    <ul class="mt-5 space-y-5">
      <li v-for="row in rows" :key="row.name">
        <div class="flex items-baseline justify-between gap-3">
          <p>
            <span class="font-semibold">{{ row.name }}</span>
            <span class="ml-2 text-sm text-zinc-500">{{ row.note }}</span>
          </p>
          <p class="shrink-0 font-semibold tabular-nums">{{ formatRange(row.size) }}</p>
        </div>
        <div class="relative mt-2 h-3 bg-zinc-100" aria-hidden="true">
          <span
            class="absolute inset-y-0 left-0 bg-sky-brand/25 transition-[width] duration-300"
            :style="{ width: `${(row.size.max / largest) * 100}%` }"
          />
          <span
            class="absolute inset-y-0 left-0 bg-sky-brand transition-[width] duration-300"
            :style="{ width: `${(row.size.min / largest) * 100}%` }"
          />
        </div>
      </li>
    </ul>
  </figure>
</template>
