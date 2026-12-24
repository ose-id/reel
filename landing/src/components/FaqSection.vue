<script setup lang="ts">
import { content } from '@/content'
import { vReveal } from '@/directives/reveal'
import CommandLine from './ui/CommandLine.vue'
import SectionBlock from './ui/SectionBlock.vue'

/** Semua jawaban langsung terlihat: jawaban pendek besar di kiri, penjelasan di kanan. */
const VERIFY_COMMAND = 'Get-FileHash .\\Reel-*-portable.exe -Algorithm SHA256'
// Urutan pertanyaan yang menyangkut peringatan Windows.
const VERIFY_INDEX = 2
</script>

<template>
  <SectionBlock id="faq" :title="content.faq.title">
    <ul class="border-t border-ink">
      <li
        v-for="(item, index) in content.faq.items"
        :key="index"
        v-reveal="index * 80"
        class="grid grid-cols-1 content-start gap-2 border-b border-zinc-200 py-8 md:grid-cols-[2fr_3fr] md:gap-x-12"
      >
        <h3 class="text-xl font-semibold md:col-start-2 md:row-start-1">{{ item.question }}</h3>
        <p
          class="font-display text-4xl font-bold tracking-[0.035em] text-balance text-sky-brand sm:text-5xl md:col-start-1 md:row-span-2 md:row-start-1"
        >
          {{ item.verdict }}
        </p>
        <div class="max-w-2xl md:col-start-2">
          <p class="leading-relaxed text-zinc-600">{{ item.answer }}</p>
          <CommandLine
            v-if="index === VERIFY_INDEX"
            class="mt-4"
            :label="content.faq.command"
            :command="VERIFY_COMMAND"
          />
        </div>
      </li>
    </ul>
  </SectionBlock>
</template>
