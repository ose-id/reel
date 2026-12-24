import { resolve } from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vite'

// Mengikuti https://v2.tauri.app/start/frontend/vite/
export default defineConfig({
  plugins: [vue(), tailwindcss()],
  resolve: {
    alias: { '@domain': resolve('src/domain'), '@shared': resolve('shared') },
  },
  // Jangan menimpa pesan error Rust di terminal.
  clearScreen: false,
  server: {
    port: 5173,
    strictPort: true,
    watch: { ignored: ['**/src-tauri/**'] },
  },
  build: {
    // WebView2 selalu diperbarui; Tailwind 4 butuh Chromium 111+.
    target: 'chrome111',
  },
})
