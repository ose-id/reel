import { resolve } from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import vue from '@vitejs/plugin-vue'
import { FontaineTransform } from 'fontaine'
import { defineConfig } from 'vite'
import { SITE_URL } from './src/config.ts'

export default defineConfig(({ command, isPreview }) => ({
  // Hasil build memakai path dari SITE_URL (halaman /id/ butuh path absolut); dev tetap di akar.
  base: command === 'build' || isPreview ? new URL(SITE_URL).pathname : '/',
  plugins: [
    vue(),
    // Font cadangan yang ukurannya disamakan dengan font web, supaya teks tidak meloncat saat
    // font tiba. Harus sebelum Tailwind supaya melihat `@import` font di CSS asli.
    // Cadangan "Reel Sans" ditulis manual di main.css (nama buatan sendiri, dengan setelan tengah).
    FontaineTransform.vite({ fallbacks: { Quintessential: ['Georgia', 'Times New Roman'] } }),
    tailwindcss(),
  ],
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
}))
