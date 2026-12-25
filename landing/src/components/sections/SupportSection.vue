<script setup lang="ts">
import WindowsLogo from '@/components/ui/WindowsLogo.vue'
import { content } from '@/content'
import type { SupportStatus } from '@/content/en'
import { vReveal } from '@/directives/reveal'

/** Cara pakai di kiri, dukungan sistem di kanan, encoder kartu grafis di bawahnya. */
const STATUS_CLASS: Record<SupportStatus, string> = {
  supported: 'text-emerald-300',
  untested: 'text-amber-300',
  unsupported: 'text-white/50',
}

// Ditulis sebagai teks, bukan logo: pemakaian logo merek butuh izin pemiliknya.
const GPU_ENCODERS = [
  { vendor: 'NVIDIA', encoder: 'NVENC' },
  { vendor: 'AMD', encoder: 'AMF' },
  { vendor: 'Intel', encoder: 'Quick Sync' },
]
</script>

<template>
  <section id="support" class="scroll-mt-20 py-20 sm:py-28">
    <div class="mx-auto grid max-w-6xl gap-14 px-4 sm:px-6 lg:grid-cols-[2fr_3fr]">
      <div id="how" class="scroll-mt-24">
        <h2 v-reveal class="font-display text-[2.6rem] font-bold sm:text-6xl">{{ content.how.title }}</h2>
        <ol class="mt-10 space-y-8">
          <li v-for="(step, index) in content.how.steps" :key="index" v-reveal="index * 120" class="flex gap-5">
            <span class="text-4xl leading-none font-light text-sky-brand tabular-nums">{{ index + 1 }}</span>
            <div>
              <h3 class="text-lg font-semibold">{{ step.title }}</h3>
              <p class="mt-1 text-zinc-600">{{ step.body }}</p>
            </div>
          </li>
        </ol>
      </div>

      <div v-reveal="150" class="bg-night p-6 text-white sm:p-10">
        <h2 class="flex items-center gap-3 font-display text-4xl font-bold sm:text-5xl">
          <WindowsLogo class="size-6!" />
          {{ content.support.title }}
        </h2>
        <dl class="mt-8 border-t border-white/20">
          <div
            v-for="(system, index) in content.support.systems"
            :key="index"
            class="flex flex-col gap-1 border-b border-white/10 py-4 sm:flex-row sm:items-baseline sm:justify-between sm:gap-6"
          >
            <dt class="font-medium">{{ system.name }}</dt>
            <dd class="text-sm sm:text-right">
              <span class="font-semibold" :class="STATUS_CLASS[system.status]">{{ system.state }}</span>
              <span class="block text-white/60">{{ system.detail }}</span>
            </dd>
          </div>
        </dl>
        <ul class="mt-6 list-disc space-y-2 pl-4 text-sm text-white/75">
          <li v-for="(need, index) in content.support.needs" :key="index">{{ need }}</li>
        </ul>
      </div>
    </div>

    <div v-reveal class="mx-auto mt-16 max-w-6xl px-4 sm:px-6">
      <div class="grid gap-8 border-t border-zinc-200 pt-10 lg:grid-cols-[2fr_3fr] lg:items-center lg:gap-14">
        <div>
          <h2 class="font-display text-4xl font-bold">{{ content.support.gpu.title }}</h2>
          <p class="mt-3 text-pretty text-zinc-600">{{ content.support.gpu.body }}</p>
        </div>
        <div>
          <ul class="flex flex-wrap justify-between gap-6 sm:px-6">
            <li v-for="gpu in GPU_ENCODERS" :key="gpu.vendor">
              <span class="block text-2xl font-bold sm:text-3xl">{{ gpu.vendor }}</span>
              <span class="block text-zinc-500">{{ gpu.encoder }}</span>
            </li>
          </ul>
          <p class="mt-6 text-sm text-zinc-500 sm:px-6">{{ content.support.gpu.note }}</p>
        </div>
      </div>
    </div>
  </section>
</template>
