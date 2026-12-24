// Tiap bahasa punya URL sendiri supaya bisa diindeks dan punya preview link sendiri.
import type { Locale } from '@shared/locale'

export const LOCALES: Locale[] = ['en', 'id']

/** Folder halaman tiap bahasa, relatif terhadap akar situs. */
export const LOCALE_DIRS: Record<Locale, string> = { en: '', id: 'id/' }

export const localePath = (locale: Locale) => `${import.meta.env.BASE_URL}${LOCALE_DIRS[locale]}`

export const localeFromPath = (path: string): Locale => (/\/id(\/(index\.html)?)?$/.test(path) ? 'id' : 'en')
