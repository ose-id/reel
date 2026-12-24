import '@/assets/main.css'
import iconUrl from '@brand/icon.svg'
import { createApp } from 'vue'
import App from './App.vue'

// Ikon tab memakai file logo yang sama dengan aplikasi.
const favicon = document.createElement('link')
favicon.rel = 'icon'
favicon.type = 'image/svg+xml'
favicon.href = iconUrl
document.head.append(favicon)

createApp(App).mount('#app')
