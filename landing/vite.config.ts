import { resolve } from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vite'

export default defineConfig({
  // Path aset relatif: hasil build jalan di domain akar maupun subfolder (github.io/reel/).
  base: './',
  plugins: [vue(), tailwindcss()],
  resolve: {
    // `shared/` berada di luar workspace ini; pastikan hanya ada satu salinan Vue.
    dedupe: ['vue'],
    alias: {
      '@': resolve(import.meta.dirname, 'src'),
      // Kalkulator ukuran memakai rumus perkiraan aplikasi.
      '@domain': resolve(import.meta.dirname, '../src/domain'),
      // Pilihan bahasa dipakai bersama aplikasi.
      '@shared': resolve(import.meta.dirname, '../shared'),
      // Logo dan screenshot dipakai bersama aplikasi dan README (satu sumber).
      '@brand': resolve(import.meta.dirname, '../src/assets'),
      '@screenshots': resolve(import.meta.dirname, '../docs'),
    },
  },
  server: { port: 5174 },
})
