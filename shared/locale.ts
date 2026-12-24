// Pilihan bahasa, dipakai aplikasi dan landing page. Default Inggris.
import { ref, watchEffect } from 'vue'

export type Locale = 'en' | 'id'

export const LOCALE_OPTIONS: { value: Locale; label: string }[] = [
  { value: 'en', label: 'EN' },
  { value: 'id', label: 'ID' },
]

const STORAGE_KEY = 'reel.locale'
// `localStorage` dan `document` tidak ada saat test di Bun.
const storage = globalThis.localStorage

export const locale = ref<Locale>(storage?.getItem(STORAGE_KEY) === 'id' ? 'id' : 'en')

watchEffect(() => {
  storage?.setItem(STORAGE_KEY, locale.value)
  if (globalThis.document) globalThis.document.documentElement.lang = locale.value
})
