<script setup lang="ts">
import logoUrl from '@brand/icon.svg'
import DownloadButton from '@/components/ui/DownloadButton.vue'
import GitHubButton from '@/components/ui/GitHubButton.vue'
import LanguageSwitch from '@/components/ui/LanguageSwitch.vue'
import { useScrollSpy } from '@/composables/useScrollSpy'
import { content, NAV_SECTIONS } from '@/content'

// Di puncak halaman menyatu dengan langit; setelah digulir menjadi kaca buram yang mengambang.
const { scrolled, progress, active } = useScrollSpy(NAV_SECTIONS)
</script>

<template>
  <header class="fixed inset-x-0 top-0 z-30 px-3 pt-3 motion-safe:animate-drop">
    <div
      class="relative mx-auto flex h-14 max-w-6xl items-center gap-2 border px-2.5 transition-[background-color,border-color,box-shadow,color] duration-300 sm:px-3"
      :class="
        scrolled
          ? 'border-ink/10 bg-white/90 text-ink shadow-lg shadow-night/20 backdrop-blur-2xl backdrop-saturate-150'
          : 'border-transparent text-white'
      "
    >
      <a href="#top" class="flex items-center gap-2 text-lg font-bold tracking-wide">
        <img :src="logoUrl" alt="" width="32" height="32">
        Reel
      </a>

      <nav :aria-label="content.nav.label" class="ml-8 hidden h-full gap-1 md:flex">
        <a
          v-for="section in NAV_SECTIONS"
          :key="section"
          :href="`#${section}`"
          :aria-current="active === section ? 'true' : undefined"
          class="group relative flex items-center px-3 text-sm font-medium"
        >
          {{ content.nav[section] }}
          <!-- Garis bawah: penuh untuk bagian yang sedang dibaca, muncul saat hover. -->
          <span
            class="absolute inset-x-3 bottom-2.5 h-0.5 origin-left transition-transform duration-300 group-hover:scale-x-100"
            :class="[scrolled ? 'bg-sky-brand' : 'bg-emerald-300', active === section ? 'scale-x-100' : 'scale-x-0']"
          />
        </a>
      </nav>

      <LanguageSwitch class="ml-auto" :on-light="scrolled" />
      <GitHubButton class="max-sm:hidden" :on-light="scrolled" />
      <DownloadButton :variant="scrolled ? 'dark' : 'light'" size="sm" />

      <!-- Penanda sejauh mana halaman sudah dibaca. -->
      <span
        v-show="scrolled"
        class="absolute bottom-0 left-0 h-0.5 bg-sky-brand"
        :style="{ width: `${progress * 100}%` }"
        aria-hidden="true"
      />
    </div>
  </header>
</template>
