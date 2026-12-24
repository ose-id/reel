// Perkiraan ukuran memakai rumus yang sama dengan aplikasi (src/domain).
import { type AudioFormat, estimateOutputSize } from '@domain/audio'
import type { SizeRange } from '@domain/types'
import { estimateVideoSize, type VideoFormat, type VideoQuality } from '@domain/video'
import { locale } from '@shared/locale'

export interface SizeRow {
  name: string
  note: string
  size: SizeRange
}

export function audioSize(format: AudioFormat, seconds: number): SizeRange {
  return estimateOutputSize(format, 192, seconds)
}

export function videoSize(format: Exclude<VideoFormat, 'copy'>, quality: VideoQuality, seconds: number): SizeRange {
  return estimateVideoSize({
    format,
    quality,
    resolution: 'source',
    durationSec: seconds,
    inputPath: 'camera.mts',
    inputSize: 0,
    // null = rekaman kamera yang umum (1080p 30 fps), sama dengan aplikasi.
    video: null,
    hasAudio: true,
  })
}

/** "14 MB", "1.2–3.4 GB": satuan desimal, angka dibulatkan secukupnya. */
export function formatRange({ min, max }: SizeRange): string {
  const unit = max >= 1e9 ? 'GB' : 'MB'
  const scale = unit === 'GB' ? 1e9 : 1e6
  const number = new Intl.NumberFormat(locale.value, { maximumSignificantDigits: 2 })
  const [low, high] = [number.format(min / scale), number.format(max / scale)]
  return low === high ? `${high} ${unit}` : `${low}–${high} ${unit}`
}
