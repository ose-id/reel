import { estimateOutputSize, TYPICAL_SPEED } from './audio'
import type { ConvertOptions, ProbedFile, QueueEntry, SizeRange } from './types'
import {
  effectiveVideoFormat,
  estimateVideoSize,
  TYPICAL_VIDEO_RATE,
  type VideoSizeInput,
  videoWorkUnits,
} from './video'

/** Biaya tetap per file (menjalankan ffprobe + ffmpeg), di luar waktu encode. Diukur ±0,4 dtk. */
export const PER_FILE_OVERHEAD_SEC = 0.4

// Di bawah progress ini, ETA dari laju progress belum stabil.
const MIN_PROGRESS_FOR_ETA = 0.05

/**
 * Pekerjaan satu file: `units` dibagi kecepatan = lama encode. Satuannya tergantung jenis:
 * detik audio (audio), piksel (encode video), atau byte (salin video).
 */
interface WorkPlan {
  /** Pekerjaan dengan key sama berbagi kecepatan terukur. */
  key: string
  units: number
  typicalRate: number
}

function videoInput(file: ProbedFile, options: ConvertOptions): VideoSizeInput {
  return {
    format: options.videoFormat,
    quality: options.videoQuality,
    resolution: options.videoResolution,
    durationSec: file.duration,
    inputPath: file.path,
    inputSize: file.size,
    video: file.video,
    hasAudio: file.hasAudio,
  }
}

export function planWork(file: ProbedFile, options: ConvertOptions): WorkPlan {
  if (options.kind === 'audio') {
    return { key: `audio:${options.format}`, units: file.duration, typicalRate: TYPICAL_SPEED[options.format] }
  }
  const format = effectiveVideoFormat(options.videoFormat, file.video, file.path)
  return {
    key: `video:${format}`,
    units: videoWorkUnits(videoInput(file, options)),
    typicalRate: TYPICAL_VIDEO_RATE[format],
  }
}

/** Perkiraan lama konversi satu file (detik). */
export function estimateSeconds(plan: WorkPlan, rate: number = plan.typicalRate): number {
  return PER_FILE_OVERHEAD_SEC + Math.max(0, plan.units) / rate
}

/** Kecepatan terukur dari satu file yang selesai; kebalikan dari estimateSeconds. */
export function measureRate(plan: WorkPlan, elapsedSec: number): number | null {
  const encodeSec = elapsedSec - PER_FILE_OVERHEAD_SEC
  if (plan.units <= 0 || encodeSec <= 0.05) return null
  return plan.units / encodeSec
}

/** Perkiraan ukuran file hasil (byte). */
export function estimateSize(file: ProbedFile, options: ConvertOptions): SizeRange {
  if (options.kind === 'audio') return estimateOutputSize(options.format, options.bitrate, file.duration, file.audio)
  return estimateVideoSize(videoInput(file, options))
}

/** Jumlahkan beberapa rentang ukuran (total antrian). */
export function sumSizeRanges(ranges: SizeRange[]): SizeRange {
  return ranges.reduce((total, range) => ({ min: total.min + range.min, max: total.max + range.max }), {
    min: 0,
    max: 0,
  })
}

/** Kecepatan yang terukur di komputer ini, per jenis pekerjaan (`WorkPlan.key`). */
export type MeasuredRates = Record<string, number>

/**
 * Sisa waktu satu file (detik). Sebelum mulai memakai kecepatan; saat diproses memakai laju
 * progress. `now` hanya dibaca untuk file yang sedang diproses, supaya pemanggil reaktif
 * tidak menghitung ulang file lain setiap detak jam.
 */
export function remainingSeconds(
  entry: QueueEntry,
  options: ConvertOptions,
  rates: MeasuredRates,
  now: () => number,
): number {
  const plan = planWork(entry, options)
  const estimate = estimateSeconds(plan, rates[plan.key])
  if (entry.status !== 'processing' || !entry.startedAt) return estimate
  const elapsed = (now() - entry.startedAt) / 1000
  if (entry.progress >= MIN_PROGRESS_FOR_ETA) return (elapsed * (1 - entry.progress)) / entry.progress
  return Math.max(0, estimate - elapsed)
}

/** Catat kecepatan dari file yang baru selesai, untuk perkiraan file berikutnya. */
export function recordRate(rates: MeasuredRates, entry: QueueEntry, options: ConvertOptions): void {
  // Ada note = pekerjaan berbeda dari rencana (mis. salin gagal lalu encode), jangan diukur.
  if (entry.note || !entry.startedAt || !entry.finishedAt) return
  const plan = planWork(entry, options)
  const rate = measureRate(plan, (entry.finishedAt - entry.startedAt) / 1000)
  if (!rate) return
  const previous = rates[plan.key]
  // Rata-rata dengan pengukuran sebelumnya supaya satu file aneh tidak terlalu berpengaruh.
  rates[plan.key] = previous ? (previous + rate) / 2 : rate
}
