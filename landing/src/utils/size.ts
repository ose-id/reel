// Perkiraan ukuran memakai rumus yang sama dengan aplikasi (src/domain).
import { estimateOutputSize, type SizeRange } from '@domain/formats'
import { estimateVideoSize, type VideoQuality, type VideoStreamInfo } from '@domain/video'
import { locale } from '@shared/locale'

export interface SizeRow {
  name: string
  note: string
  size: SizeRange
}

/** Rekaman kamera yang umum: 1080p 30 fps. */
const CAMERA_VIDEO: VideoStreamInfo = {
  codec: 'h264',
  width: 1920,
  height: 1080,
  sampleAspect: 1,
  fps: 30,
  interlaced: false,
  progressive: true,
  hdr: false,
  pixelFormat: 'yuv420p',
}

export function audioSize(format: 'mp3' | 'm4a' | 'wav' | 'flac', seconds: number): SizeRange {
  return estimateOutputSize(format, 192, seconds)
}

export function videoSize(format: 'h264' | 'h265', quality: VideoQuality, seconds: number): SizeRange {
  return estimateVideoSize({
    format,
    quality,
    resolution: 'source',
    durationSec: seconds,
    inputPath: 'camera.mts',
    inputSize: 0,
    video: CAMERA_VIDEO,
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
