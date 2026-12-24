import { locale } from '@shared/locale'
import { computed } from 'vue'
import type { Message } from '../bindings/Message'
import { en } from './en'
import { id } from './id'

const DICTIONARIES = { en, id }

/** Kamus bahasa yang sedang aktif; reaktif, jadi UI ikut berubah saat bahasa diganti. */
export const t = computed(() => DICTIONARIES[locale.value])

export function translateMessage(message: Message): string {
  // TypeScript tidak bisa menghubungkan kode dengan parameternya lewat indeks dinamis.
  const format = t.value.messages[message.code] as (message: Message) => string
  return format(message)
}
