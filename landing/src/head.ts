// Tag <head> dan sitemap untuk hasil build. Teksnya diambil dari konten halaman (satu sumber).

import titleFont from '@fontsource/quintessential/files/quintessential-latin-400-normal.woff2?url'
import bodyFont from '@fontsource-variable/geomini/files/geomini-latin-wght-normal.woff2?url'
import type { Locale } from '@shared/locale'
import { OSE_URL, RELEASES_URL, REPO_URL, SITE_URL } from './config'
import { en } from './content/en'
import { id } from './content/id'
import { LOCALE_DIRS, LOCALES } from './locales'

const CONTENT = { en, id }
const OG_LOCALES: Record<Locale, string> = { en: 'en_US', id: 'id_ID' }
/** Warna langit hero; Discord memakainya sebagai garis tepi preview. */
const THEME_COLOR = '#0f31c4'

const pageUrl = (locale: Locale) => `${SITE_URL}${LOCALE_DIRS[locale]}`
const escapeHtml = (value: string) => value.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;')

/** `imageVersion` berubah jika gambar berubah, karena WhatsApp dan kawan-kawan menyimpannya per URL. */
export function headTags(locale: Locale, imageVersion: string): string {
  const { meta } = CONTENT[locale]
  const url = pageUrl(locale)
  const image = `${SITE_URL}og/${locale}.jpg?v=${imageVersion}`

  const properties: [string, string][] = [
    ['og:type', 'website'],
    ['og:site_name', 'Reel'],
    ['og:url', url],
    ['og:title', meta.title],
    ['og:description', meta.share],
    ['og:locale', OG_LOCALES[locale]],
    ...LOCALES.filter((other) => other !== locale).map((other): [string, string] => [
      'og:locale:alternate',
      OG_LOCALES[other],
    ]),
    ['og:image', image],
    ['og:image:type', 'image/jpeg'],
    ['og:image:width', '1200'],
    ['og:image:height', '630'],
    ['og:image:alt', meta.imageAlt],
  ]
  const names: [string, string][] = [
    ['description', meta.description],
    ['theme-color', THEME_COLOR],
    ['twitter:card', 'summary_large_image'],
    ['twitter:title', meta.title],
    ['twitter:description', meta.share],
    ['twitter:image', image],
    ['twitter:image:alt', meta.imageAlt],
  ]
  // Tanpa rating atau ulasan: tidak ada yang asli, jadi tidak dikarang.
  const app = {
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    name: 'Reel',
    description: meta.description,
    url,
    image,
    inLanguage: locale,
    applicationCategory: 'MultimediaApplication',
    operatingSystem: 'Windows 10, Windows 11',
    offers: { '@type': 'Offer', price: 0, priceCurrency: 'USD' },
    downloadUrl: RELEASES_URL,
    sameAs: REPO_URL,
    publisher: { '@type': 'Organization', name: 'OSE', url: OSE_URL },
  }

  return [
    // Font diunduh sejak awal, tanpa menunggu CSS selesai dibaca, supaya pergantiannya nyaris tidak terlihat.
    ...[bodyFont, titleFont].map(
      (href) => `<link rel="preload" href="${href}" as="font" type="font/woff2" crossorigin>`,
    ),
    `<title>${escapeHtml(meta.title)}</title>`,
    ...names.map(([name, value]) => `<meta name="${name}" content="${escapeHtml(value)}">`),
    `<link rel="canonical" href="${url}">`,
    ...LOCALES.map((other) => `<link rel="alternate" hreflang="${other}" href="${pageUrl(other)}">`),
    `<link rel="alternate" hreflang="x-default" href="${pageUrl('en')}">`,
    ...properties.map(([property, value]) => `<meta property="${property}" content="${escapeHtml(value)}">`),
    `<link rel="icon" type="image/svg+xml" href="${import.meta.env.BASE_URL}icon.svg">`,
    `<link rel="apple-touch-icon" href="${import.meta.env.BASE_URL}apple-touch-icon.png">`,
    `<script type="application/ld+json">${JSON.stringify(app).replaceAll('<', '\\u003c')}</script>`,
  ].join('\n    ')
}

/** Berlaku karena situs ada di akar domain; di subfolder crawler mengabaikan robots.txt. */
export const robots = () => `User-agent: *\nAllow: /\nSitemap: ${SITE_URL}sitemap.xml\n`

export function sitemap(): string {
  const urls = LOCALES.map((locale) => `  <url><loc>${pageUrl(locale)}</loc></url>`).join('\n')
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`
}
