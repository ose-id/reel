// Halaman sumber gambar preview link; hanya dibuka oleh scripts/og-image.ts, tidak ikut di-build.
import '@/assets/main.css'
import { locale } from '@shared/locale'
import { createApp } from 'vue'
import OgCard from './OgCard.vue'

locale.value = new URLSearchParams(location.search).get('lang') === 'id' ? 'id' : 'en'
createApp(OgCard).mount('#og')
