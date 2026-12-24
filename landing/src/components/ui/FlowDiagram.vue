<script setup lang="ts">
import { computed, useTemplateRef } from 'vue'
import { useLoop } from '@/composables/useLoop'
import type { Content } from '@/content/en'

/** Alur bersambung yang menyala bergantian: bertumpuk di HP, berjajar di layar lebar. */
const props = defineProps<{ steps: Content['features']['camera']['flow'] }>()

const list = useTemplateRef<HTMLOListElement>('list')
const loop = useLoop(list, 4.5, 0)
const active = computed(() => Math.floor(loop.value * props.steps.length))
</script>

<template>
  <ol ref="list" class="flex w-full max-w-xl flex-col items-center sm:flex-row sm:items-stretch">
    <li v-for="(step, index) in steps" :key="step.title" class="contents">
      <span
        v-if="index > 0"
        class="h-4 w-px shrink-0 transition-colors duration-500 sm:h-px sm:w-5 sm:self-center"
        :class="index <= active ? 'bg-emerald-300' : 'bg-white/30'"
        aria-hidden="true"
      />
      <div
        class="w-full max-w-64 border backdrop-blur transition-[background-color,border-color,translate] duration-500 sm:flex-1"
        :class="index === active ? '-translate-y-1 border-emerald-300/70 bg-white/16' : 'border-white/15 bg-white/8'"
      >
        <p class="border-b border-white/10 px-3 py-2 text-sm font-semibold">{{ step.title }}</p>
        <div class="px-3 py-2.5">
          <p class="text-xs text-white/80">{{ step.detail }}</p>
          <p v-if="step.tags.length" class="mt-2 flex gap-1">
            <span v-for="tag in step.tags" :key="tag" class="bg-ink/70 px-1.5 py-0.5 font-mono text-[10px]">
              {{ tag }}
            </span>
          </p>
        </div>
      </div>
    </li>
  </ol>
</template>
