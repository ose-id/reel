// Dipakai scripts/prerender.ts: merender halaman menjadi HTML saat build.
import { type Locale, locale } from '@shared/locale'
import { createSSRApp } from 'vue'
import { renderToString } from 'vue/server-renderer'
import App from './App.vue'

export { headTags, robots, sitemap } from './head'
export { LOCALE_DIRS, LOCALES } from './locales'

export function render(value: Locale): Promise<string> {
  locale.value = value
  return renderToString(createSSRApp(App))
}
