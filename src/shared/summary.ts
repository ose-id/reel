import type { QueueSummary } from './types'

/** Contoh: "3 berhasil, 1 gagal, 1 dibatalkan". Dipakai di notifikasi OS dan toast. */
export function formatSummary(summary: QueueSummary): string {
  const parts = [`${summary.succeeded} berhasil`, `${summary.failed} gagal`]
  if (summary.cancelled > 0) parts.push(`${summary.cancelled} dibatalkan`)
  return parts.join(', ')
}
