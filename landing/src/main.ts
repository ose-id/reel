import '@/assets/main.css'
import iconUrl from '@brand/icon.svg'
import { locale } from '@shared/locale'
import { createApp, createSSRApp, watch } from 'vue'
import App from './App.vue'
import { localeFromPath, localePath } from './locales'

// Saat dev belum ada ikon tab dari prerender; pakai file logo yang sama dengan aplikasi.
if (!document.querySelector('link[rel="icon"]')) {
  const favicon = document.createElement('link')
  favicon.rel = 'icon'
  favicon.type = 'image/svg+xml'
  favicon.href = iconUrl
  document.head.append(favicon)
}

// Halaman /id/ selalu Indonesia. Di halaman utama, pilihan tersimpan diterapkan sesudah
// hydrate supaya markup hasil prerender cocok dulu.
const saved = locale.value
const pageLocale = localeFromPath(location.pathname)
locale.value = pageLocale

// Saat dev `#app` kosong (belum di-prerender).
const root = document.querySelector('#app')
const app = root?.firstElementChild ? createSSRApp(App) : createApp(App)
app.mount('#app')

if (pageLocale === 'en') locale.value = saved
// Ganti bahasa ikut mengganti URL, tanpa memuat ulang.
watch(
  locale,
  (value) => history.replaceState(history.state, '', `${localePath(value)}${location.search}${location.hash}`),
  { immediate: true },
)
