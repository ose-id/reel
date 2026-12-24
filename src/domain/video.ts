import rules from '@shared/rules.json'
import type { VideoFormat } from '../bindings/VideoFormat'
import type { VideoQuality } from '../bindings/VideoQuality'
import type { VideoResolution } from '../bindings/VideoResolution'
import type { VideoStreamInfo } from '../bindings/VideoStreamInfo'
import type { SizeRange } from './types'

export type { VideoFormat, VideoQuality, VideoResolution, VideoStreamInfo }

/** Output video selalu MP4: diputar di HP, TV, WhatsApp, YouTube, dan editor. */
export const VIDEO_FORMATS = ['h264', 'h265', 'copy'] as const satisfies readonly VideoFormat[]

export const VIDEO_QUALITIES = ['small', 'balanced', 'high'] as const satisfies readonly VideoQuality[]

export const VIDEO_RESOLUTIONS = ['source', '1080', '720'] as const satisfies readonly VideoResolution[]

/** Batas sisi pendek (px). Berlaku juga untuk video portrait; video kecil tidak diperbesar. */
const VIDEO_RESOLUTION_LIMIT: Record<VideoResolution, number | null> = rules.video.resolutionLimit

/** Audio di video hasil: AAC stereo (5.1 di-downmix) agar suaranya keluar di semua perangkat. */
const VIDEO_AUDIO_BITRATE_KBPS = rules.video.audioBitrateKbps

/**
 * Codec + pixel format yang aman disalin ke MP4 tanpa encode ulang, yaitu yang bisa diputar
 * HP, TV, dan Windows. H.264 4:2:2/4:4:4/10-bit (mis. dari kamera pro) secara teknis bisa
 * disalin, tetapi banyak perangkat menampilkan layar hitam/hijau, jadi di-encode ulang.
 */
const COPYABLE_VIDEO: Record<string, string[]> = rules.video.copyable

/**
 * Wadah yang menyimpan waktu tampil tiap frame dengan benar. AVI (dan sejenisnya) tidak:
 * H.264 ber-B-frame dari AVI yang disalin ke MP4 "sukses" tanpa error, tetapi urutan
 * frame-nya salah sehingga gambar tersendat. Jadi selain wadah ini selalu di-encode ulang.
 */
const COPY_SAFE_CONTAINERS: readonly string[] = rules.video.copySafeContainers

function extensionOf(path: string): string {
  const name = path.slice(Math.max(path.lastIndexOf('/'), path.lastIndexOf('\\')) + 1)
  const dot = name.lastIndexOf('.')
  return dot > 0 ? name.slice(dot).toLowerCase() : ''
}

export function canCopyVideo(video: VideoStreamInfo | null, inputPath: string): boolean {
  return (
    video !== null &&
    (COPYABLE_VIDEO[video.codec]?.includes(video.pixelFormat) ?? false) &&
    COPY_SAFE_CONTAINERS.includes(extensionOf(inputPath))
  )
}

/**
 * Format yang benar-benar dipakai: "salin" untuk video yang tidak aman disalin
 * (MPEG-2, DV, WMV, H.264 4:4:4, H.264 di AVI, dll.) otomatis di-encode H.264.
 */
export function effectiveVideoFormat(
  format: VideoFormat,
  video: VideoStreamInfo | null,
  inputPath: string,
): VideoFormat {
  return format === 'copy' && !canCopyVideo(video, inputPath) ? 'h264' : format
}

const even = (n: number) => Math.max(2, Math.trunc(n / 2) * 2)

/**
 * Ukuran gambar hasil encode: piksel persegi, sisi pendek dibatasi, dimensi genap
 * (wajib untuk yuv420p). Rumus yang sama dipakai filter `scale` di Rust (src-tauri/src/media/video.rs).
 */
export function outputDimensions(
  video: VideoStreamInfo,
  resolution: VideoResolution,
): { width: number; height: number } {
  const limit = VIDEO_RESOLUTION_LIMIT[resolution] ?? Number.POSITIVE_INFINITY
  const displayWidth = video.width * (video.sampleAspect || 1)
  if (displayWidth >= video.height) {
    const height = Math.min(limit, video.height)
    return { width: even((height * displayWidth) / video.height), height: even(height) }
  }
  const width = Math.min(limit, displayWidth)
  return { width: even(width), height: even((width * video.height) / displayWidth) }
}

// Bit per piksel hasil H.264 preset "fast" untuk rekaman kamera biasa (bukan angka pasti:
// tergantung gerakan & noise). H.265 ±60% dari H.264 pada tingkat kualitas yang sama.
const H264_BITS_PER_PIXEL: Record<VideoQuality, SizeRange> = {
  small: { min: 0.025, max: 0.07 },
  balanced: { min: 0.05, max: 0.15 },
  high: { min: 0.1, max: 0.3 },
}
const H265_SIZE_FACTOR = 0.6
const FALLBACK_VIDEO: VideoStreamInfo = {
  codec: '',
  width: 1920,
  height: 1080,
  sampleAspect: 1,
  fps: 30,
  interlaced: false,
  progressive: true,
  hdr: false,
  pixelFormat: 'yuv420p',
}

/** Piksel per detik hasil encode. Interlaced di-deinterlace ke jumlah frame yang sama. */
function encodedPixelsPerSecond(video: VideoStreamInfo | null, resolution: VideoResolution): number {
  const source = video ?? FALLBACK_VIDEO
  const { width, height } = outputDimensions(source, resolution)
  return width * height * (source.fps || FALLBACK_VIDEO.fps)
}

export interface VideoSizeInput {
  format: VideoFormat
  quality: VideoQuality
  resolution: VideoResolution
  durationSec: number
  /** Ukuran file sumber (byte), untuk mode salin. */
  inputSize: number
  /** Path sumber; wadahnya menentukan aman disalin atau tidak. */
  inputPath: string
  video: VideoStreamInfo | null
  hasAudio: boolean
}

/**
 * Setelan encode yang benar-benar dipakai. "Salin" yang terpaksa di-encode memakai kualitas
 * seimbang dan resolusi asli, sama dengan src-tauri/src/jobs.rs.
 */
function effectiveEncode(input: VideoSizeInput) {
  const forced = input.format === 'copy'
  return {
    format: effectiveVideoFormat(input.format, input.video, input.inputPath),
    quality: forced ? 'balanced' : input.quality,
    resolution: forced ? 'source' : input.resolution,
  } as const
}

/** Perkiraan ukuran MP4 hasil (byte). Encode ulang hanya perkiraan kasar karena tergantung isi video. */
export function estimateVideoSize(input: VideoSizeInput): SizeRange {
  const seconds = Math.max(0, input.durationSec)
  const { format, quality, resolution } = effectiveEncode(input)
  if (format === 'copy') {
    // Video disalin apa adanya; hanya audio yang mungkin di-encode ulang (selisih kecil).
    return { min: input.inputSize * 0.9, max: input.inputSize * 1.05 }
  }
  const bpp = H264_BITS_PER_PIXEL[quality]
  const factor = format === 'h265' ? H265_SIZE_FACTOR : 1
  const pixels = encodedPixelsPerSecond(input.video, resolution) * seconds
  const audio = input.hasAudio ? ((VIDEO_AUDIO_BITRATE_KBPS * 1000) / 8) * seconds : 0
  return {
    min: (pixels * bpp.min * factor) / 8 + audio,
    max: (pixels * bpp.max * factor) / 8 + audio,
  }
}

/**
 * Kecepatan tipikal di laptop/PC biasa, dibulatkan ke bawah dari pengukuran (Nov 2026, 1080p30):
 * x264 fast 55–400 Mpx/dtk, x265 fast 40–150 Mpx/dtk tergantung isi video; salin dibatasi disk.
 * Satuan: piksel/detik untuk encode, byte/detik untuk salin.
 */
export const TYPICAL_VIDEO_RATE: Record<VideoFormat, number> = {
  h264: 120_000_000,
  h265: 45_000_000,
  copy: 150_000_000,
}

/** Banyaknya "pekerjaan" satu file dalam satuan TYPICAL_VIDEO_RATE. */
export function videoWorkUnits(input: VideoSizeInput): number {
  const { format, resolution } = effectiveEncode(input)
  if (format === 'copy') return input.inputSize
  return encodedPixelsPerSecond(input.video, resolution) * Math.max(0, input.durationSec)
}
