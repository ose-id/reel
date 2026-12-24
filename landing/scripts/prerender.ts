// Menulis HTML jadi tiap bahasa, sitemap, dan ikon ke dist/. Dijalankan `bun run build`
// sesudah build Vite untuk browser dan untuk server (node_modules/.ssr).
import { createHash } from 'node:crypto'
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

const root = resolve(import.meta.dirname, '..')
const dist = join(root, 'dist')
const server = join(root, 'node_modules', '.ssr', 'entry-server.js')
const { render, headTags, robots, sitemap, LOCALES, LOCALE_DIRS } = (await import(
  server
)) as typeof import('../src/entry-server')

const template = readFileSync(join(dist, 'index.html'), 'utf8')
for (const marker of ['<html lang="en">', '<!--head-->', '<!--app-->']) {
  if (!template.includes(marker)) throw new Error(`index.html tidak memuat ${marker}`)
}

for (const locale of LOCALES) {
  const image = readFileSync(join(dist, 'og', `${locale}.jpg`))
  const imageVersion = createHash('sha256').update(image).digest('hex').slice(0, 8)
  const body = await render(locale)
  const html = template
    .replace('<html lang="en">', `<html lang="${locale}">`)
    .replace('<!--head-->', () => headTags(locale, imageVersion))
    .replace('<!--app-->', () => body)
  const folder = join(dist, LOCALE_DIRS[locale])
  mkdirSync(folder, { recursive: true })
  writeFileSync(join(folder, 'index.html'), html)
}

writeFileSync(join(dist, 'sitemap.xml'), sitemap())
writeFileSync(join(dist, 'robots.txt'), robots())
// Ikon berasal dari file logo aplikasi, tidak disalin ke repo dua kali.
copyFileSync(join(root, '..', 'src', 'assets', 'icon.svg'), join(dist, 'icon.svg'))
copyFileSync(join(root, '..', 'src-tauri', 'icons', 'icon.png'), join(dist, 'apple-touch-icon.png'))
console.log(`prerender: ${LOCALES.join(', ')}`)
