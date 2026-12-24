<script setup lang="ts">
import { LOCALE_OPTIONS, locale } from '@shared/locale'
import { content } from '@/content'

/** Dua tombol persegi (1:1). `onLight` untuk latar terang. */
defineProps<{ onLight: boolean }>()
</script>

<template>
  <fieldset class="flex shrink-0 ring-1 ring-inset" :class="onLight ? 'ring-ink/15' : 'ring-white/25'">
    <legend class="sr-only">{{ content.nav.language }}</legend>
    <button
      v-for="option in LOCALE_OPTIONS"
      :key="option.value"
      type="button"
      :aria-pressed="locale === option.value"
      class="size-9 cursor-pointer text-xs font-semibold transition-colors"
      :class="
        locale === option.value
          ? onLight
            ? 'bg-ink text-white'
            : 'bg-white text-ink'
          : onLight
            ? 'hover:bg-ink/5'
            : 'hover:bg-white/10'
      "
      @click="locale = option.value"
    >
      {{ option.label }}
    </button>
  </fieldset>
</template>
