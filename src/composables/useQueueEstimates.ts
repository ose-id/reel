import { estimateSeconds, estimateSize, planWork } from '@domain/estimate'
import { sumSizeRanges } from '@domain/formats'
import type { ConvertOptions } from '@domain/types'
import { computed, type Ref } from 'vue'
import { t } from '../i18n'
import { formatBytes, formatEta, formatSizeRange } from '../utils/format'
import type { QueueEntry } from './useConverter'
import { useNow } from './useNow'

/** Isi kolom "Hasil" untuk satu baris antrian. */
export interface RowEstimate {
  size: string
  time: string
  /** true = angka asli dari file yang sudah selesai, bukan perkiraan. */
  actual: boolean
}

// Di bawah progress ini, ETA dari laju progress belum stabil.
const MIN_PROGRESS_FOR_ETA = 0.05

/**
 * Perkiraan ukuran & waktu per file dan total antrian. Sebelum mulai memakai
 * kecepatan tipikal; saat berjalan memakai laju progress dan kecepatan terukur.
 */
export function useQueueEstimates(
  queue: Ref<QueueEntry[]>,
  options: ConvertOptions,
  measuredRates: Record<string, number>,
  running: Ref<boolean>,
) {
  const now = useNow(running)

  function remainingSeconds(entry: QueueEntry): number {
    const plan = planWork(entry, options)
    const estimate = estimateSeconds(plan, measuredRates[plan.key])
    if (entry.status !== 'processing' || !entry.startedAt) return estimate
    const elapsed = (now.value - entry.startedAt) / 1000
    if (entry.progress >= MIN_PROGRESS_FOR_ETA) return (elapsed * (1 - entry.progress)) / entry.progress
    return Math.max(0, estimate - elapsed)
  }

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
    const eta = formatEta(remainingSeconds(entry))
    const time = entry.status === 'processing' ? t.value.estimate.left(eta) : `~${eta}`
    return { size, time, actual: false }
  }

  const rows = computed(() => new Map(queue.value.map((entry) => [entry.id, rowEstimate(entry)])))

  /**
   * Sisa waktu total. Saat berjalan: item yang sedang/akan diproses.
   * Saat diam: semua yang akan diproses jika "Mulai" ditekan (belum selesai).
   */
  const remainingTotal = computed(() =>
    queue.value
      .filter((entry) =>
        running.value ? entry.status === 'waiting' || entry.status === 'processing' : entry.status !== 'done',
      )
      .reduce((sum, entry) => sum + remainingSeconds(entry), 0),
  )

  /** Perkiraan total ukuran file yang belum dikonversi; null = tidak ada. */
  const pendingSize = computed(() => {
    const pending = queue.value.filter((e) => e.status !== 'done')
    return pending.length ? formatSizeRange(sumSizeRanges(pending.map((e) => estimateSize(e, options)))) : null
  })

  return { rows, remainingTotal, pendingSize }
}
