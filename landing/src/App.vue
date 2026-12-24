<script setup lang="ts">
import { watchEffect } from 'vue'
import DownloadSection from './components/DownloadSection.vue'
import FaqSection from './components/FaqSection.vue'
import FormatSection from './components/FormatSection.vue'
import HeroSection from './components/HeroSection.vue'
import SiteFooter from './components/SiteFooter.vue'
import SiteHeader from './components/SiteHeader.vue'
import SupportSection from './components/SupportSection.vue'
import UseCaseSection from './components/UseCaseSection.vue'
import { content } from './content'

// Judul tab dan deskripsi mengikuti bahasa yang dipilih.
watchEffect(() => {
  document.title = content.value.meta.title
  document.querySelector('meta[name="description"]')?.setAttribute('content', content.value.meta.description)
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
