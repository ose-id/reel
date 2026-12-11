import { estimateOutputSize, type SizeRange, TYPICAL_SPEED } from './formats'
import type { ConvertOptions, ProbedFile } from './types'
import {
  effectiveVideoFormat,
  estimateVideoSize,
  TYPICAL_VIDEO_RATE,
  type VideoSizeInput,
  videoWorkUnits,
} from './video'

/** Biaya tetap per file (menjalankan ffprobe + ffmpeg), di luar waktu encode. Diukur ±0,4 dtk. */
export const PER_FILE_OVERHEAD_SEC = 0.4

/**
 * Pekerjaan satu file: `units` dibagi kecepatan = lama encode. Satuannya tergantung jenis:
 * detik audio (audio), piksel (encode video), atau byte (salin video).
 */
export interface WorkPlan {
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
