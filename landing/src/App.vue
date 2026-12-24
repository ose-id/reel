<script setup lang="ts">
import { onMounted, watch } from 'vue'
import SiteFooter from './components/layout/SiteFooter.vue'
import SiteHeader from './components/layout/SiteHeader.vue'
import DownloadSection from './components/sections/DownloadSection.vue'
import FaqSection from './components/sections/FaqSection.vue'
import FormatSection from './components/sections/FormatSection.vue'
import HeroSection from './components/sections/HeroSection.vue'
import SupportSection from './components/sections/SupportSection.vue'
import UseCaseSection from './components/sections/UseCaseSection.vue'
import { content } from './content'

// Judul tab dan deskripsi mengikuti bahasa yang dipilih. Hanya di browser: saat prerender
// keduanya sudah ditulis oleh head.ts.
onMounted(() => {
  watch(
    content,
    ({ meta }) => {
      document.title = meta.title
      document.querySelector('meta[name="description"]')?.setAttribute('content', meta.description)
    },
    { immediate: true },
  )
})
</script>

<template>
  <SiteHeader />
  <main>
    <HeroSection />
    <!-- Cahaya biru muda di sisi kiri dan kanan bagian putih. -->
    <div class="side-glow">
      <UseCaseSection />
      <FormatSection />
      <SupportSection />
      <FaqSection />
    </div>
    <DownloadSection />
  </main>
  <SiteFooter />
</template>
