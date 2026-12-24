import { locale } from '@shared/locale'
import { computed } from 'vue'
import { en } from './en'
import { id } from './id'

const CONTENT = { en, id }

/** Teks dalam bahasa aktif; reaktif, jadi halaman ikut berubah saat bahasa diganti. */
export const content = computed(() => CONTENT[locale.value])

export const NAV_SECTIONS = ['features', 'formats', 'support', 'faq'] as const

/** Format masukan yang benar-benar didukung aplikasi. */
export const SOURCE_FORMATS = ['MTS', 'M2TS', 'MOV', 'MXF', 'DV', 'MKV', 'AVI', 'MP4', 'WMV']
