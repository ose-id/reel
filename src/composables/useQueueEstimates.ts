import { estimateSize, type MeasuredRates, remainingSeconds, sumSizeRanges } from '@domain/estimate'
import type { ConvertOptions, QueueEntry } from '@domain/types'
import { computed, type Ref } from 'vue'
import { t } from '../i18n'
import { formatBytes, formatEta, formatSizeRange } from '../utils/format'
import { useNow } from './useNow'

/** Isi kolom "Hasil" untuk satu baris antrian. */
export interface RowEstimate {
  size: string
  time: string
  /** true = angka asli dari file yang sudah selesai, bukan perkiraan. */
  actual: boolean
}

/** Perkiraan ukuran & waktu per file dan total antrian. */
export function useQueueEstimates(
  queue: Ref<QueueEntry[]>,
  /** Yang belum selesai dikonversi. */
  pending: Ref<QueueEntry[]>,
  options: ConvertOptions,
  measuredRates: MeasuredRates,
  running: Ref<boolean>,
) {
  const now = useNow(running)
  const secondsLeft = (entry: QueueEntry) => remainingSeconds(entry, options, measuredRates, () => now.value)

  /** Dipanggil tiap baris di `computed`-nya sendiri, jadi hanya baris yang berubah yang digambar ulang. */
  function rowEstimate(entry: QueueEntry): RowEstimate {
    if (entry.status === 'done' && entry.outputSize !== undefined) {
      const took = entry.startedAt && entry.finishedAt ? (entry.finishedAt - entry.startedAt) / 1000 : null
      return {
        size: formatBytes(entry.outputSize),
        time: took === null ? '' : t.value.estimate.took(formatEta(took)),
        actual: true,
      }
    }
    const size = formatSizeRange(estimateSize(entry, options))
    const eta = formatEta(secondsLeft(entry))
    const time = entry.status === 'processing' ? t.value.estimate.left(eta) : `~${eta}`
    return { size, time, actual: false }
  }

  const processing = computed(() => queue.value.find((entry) => entry.status === 'processing'))

  // Dipisah dari file yang sedang diproses supaya tidak dijumlah ulang setiap progress berubah.
  // Saat berjalan: yang akan diproses. Saat diam: semua yang akan diproses jika "Mulai" ditekan.
  const queuedSeconds = computed(() =>
    pending.value
      .filter((entry) => (running.value ? entry.status === 'waiting' : entry.status !== 'processing'))
      .reduce((sum, entry) => sum + secondsLeft(entry), 0),
  )

  const remainingTotal = computed(() => queuedSeconds.value + (processing.value ? secondsLeft(processing.value) : 0))

  /** Perkiraan total ukuran file yang belum dikonversi; null = tidak ada. */
  const pendingSize = computed(() =>
    pending.value.length
      ? formatSizeRange(sumSizeRanges(pending.value.map((entry) => estimateSize(entry, options))))
      : null,
  )

  return { rowEstimate, remainingTotal, pendingSize }
}
