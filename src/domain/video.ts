import rules from '@shared/rules.json'
import type { ScreenFit } from '../bindings/ScreenFit'
import type { VideoDepth } from '../bindings/VideoDepth'
import type { VideoFormat } from '../bindings/VideoFormat'
import type { VideoQuality } from '../bindings/VideoQuality'
import type { VideoResolution } from '../bindings/VideoResolution'
import type { VideoStreamInfo } from '../bindings/VideoStreamInfo'
import type { SizeRange } from './types'

export type { ScreenFit, VideoDepth, VideoFormat, VideoQuality, VideoResolution, VideoStreamInfo }

/** H.264/H.265/salin menghasilkan MP4; ProRes, DNxHR (editing), dan DXV (layar acara) MOV. */
export const VIDEO_FORMATS = [
  'h264',
  'h265',
  'prores',
  'dnxhr',
  'dxv',
  'copy',
] as const satisfies readonly VideoFormat[]

export const SCREEN_FITS = ['source', 'fit', 'fill', 'stretch'] as const satisfies readonly ScreenFit[]

/** Batas lebar dan tinggi layar (px), sama dengan yang diperiksa Rust. */
export const SCREEN_LIMITS: { min: number; max: number } = rules.video.screen

export const isScreenSide = (value: unknown): value is number =>
  Number.isInteger(value) && (value as number) >= SCREEN_LIMITS.min && (value as number) <= SCREEN_LIMITS.max

/** Ukuran layar yang berlaku: hanya DXV, dan hanya jika tidak memakai ukuran sumber. */
export function screenSize(format: VideoFormat, fit: ScreenFit, width: number, height: number) {
  return format === 'dxv' && fit !== 'source' ? { width, height } : null
}

type EditingFormat = Extract<VideoFormat, 'prores' | 'dnxhr'>

export const isEditingFormat = (format: VideoFormat): format is EditingFormat =>
  format === 'prores' || format === 'dnxhr'

/** Nama profil resmi ProRes/DNxHR untuk tiap tingkat kualitas. */
export const EDITING_PROFILES: Record<EditingFormat, Record<VideoQuality, string>> = {
  prores: { small: 'Proxy', balanced: '422', high: '422 HQ' },
  dnxhr: { small: 'LB', balanced: 'SQ', high: 'HQX' },
}

/** Chroma dan bit per sampel dari nama pixel format ffmpeg; null = tidak dikenali. */
export function pixelInfo(pixelFormat: string): { chroma: string; bits: number } | null {
  const match = /^(?:yuvj?|yuva)(420|422|444)p(\d*)/.exec(pixelFormat)
  if (!match) return null
  const [, sampling = '420', bits] = match
  return { chroma: [...sampling].join(':'), bits: Number(bits) || 8 }
}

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

/** Spesifikasi teknis hasil, mis. "libx264 · CRF 23 · 8-bit 4:2:0 · AAC 192k · .mp4"; '' untuk salin. */
export function encodeSpec(format: VideoFormat, quality: VideoQuality, depth: VideoDepth, gpu: boolean): string {
  if (format === 'copy') return ''
  if (format === 'dxv') return 'DXV DXT1 · RGB · PCM 16-bit · .mov'
  if (isEditingFormat(format)) {
    const profile = EDITING_PROFILES[format][quality]
    const picture = format === 'prores' || quality === 'high' ? '10-bit 4:2:2' : '8-bit 4:2:2'
    const name = format === 'prores' ? `ProRes ${profile}` : `DNxHR ${profile}`
    return `${name} · ${picture} · PCM 24-bit · .mov`
  }
  const crf = rules.video.crf[format][quality]
  const codec = format === 'h265' ? 'libx265' : 'libx264'
  const encoder = gpu ? `GPU ${format === 'h265' ? 'H.265' : 'H.264'} · Q ${crf}` : `${codec} · CRF ${crf}`
  const bits = format === 'h265' ? depth : '8'
  return `${encoder} · ${bits}-bit 4:2:0 · AAC ${VIDEO_AUDIO_BITRATE_KBPS}k · .mp4`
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
// ProRes dan DNxHR berbitrate hampir tetap: Proxy/LB, 422/SQ, HQ/HQX.
const EDITING_BITS_PER_PIXEL: Record<VideoQuality, number> = { small: 0.72, balanced: 2.35, high: 3.55 }
const PCM24_BYTES_PER_SAMPLE = 3
// DXV (DXT1) paling besar 4 bit per piksel: grafis dan animasi 0,3–1,5, rekaman kamera 2,5–3,5.
const DXV_BITS_PER_PIXEL: SizeRange = { min: 0.5, max: 3.5 }
const PCM16_BYTES_PER_SAMPLE = 2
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

/** Piksel per detik hasil encode. Interlaced: satu frame per frame, atau per field (`doubleRate`). */
function encodedPixelsPerSecond(
  video: VideoStreamInfo | null,
  resolution: VideoResolution,
  doubleRate = false,
  screen: VideoSizeInput['screen'] = null,
): number {
  const source = video ?? FALLBACK_VIDEO
  const { width, height } = screen ?? outputDimensions(source, resolution)
  const rate = (source.fps || FALLBACK_VIDEO.fps) * (doubleRate && source.interlaced ? 2 : 1)
  return width * height * rate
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
  /** Bentuk tiap trek audio hasil; kosong/tidak diisi = satu trek stereo 48 kHz. */
  audioOutputs?: readonly { channels: number; sampleRate: number }[]
  doubleRate?: boolean
  /** Ukuran layar (DXV); kosong = ukuran sumber. */
  screen?: { width: number; height: number } | null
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
    // DXV mengatur ukurannya lewat ukuran layar.
    resolution: forced || input.format === 'dxv' ? 'source' : input.resolution,
    doubleRate: !forced && input.doubleRate === true,
  } as const
}

/** Perkiraan ukuran MP4 hasil (byte). Encode ulang hanya perkiraan kasar karena tergantung isi video. */
export function estimateVideoSize(input: VideoSizeInput): SizeRange {
  const seconds = Math.max(0, input.durationSec)
  const { format, quality, resolution, doubleRate } = effectiveEncode(input)
  if (format === 'copy') {
    // Video disalin apa adanya; hanya audio yang mungkin di-encode ulang (selisih kecil).
    return { min: input.inputSize * 0.9, max: input.inputSize * 1.05 }
  }
  const pixels = encodedPixelsPerSecond(input.video, resolution, doubleRate, input.screen) * seconds
  const outputs = input.audioOutputs?.length ? input.audioOutputs : [{ channels: 2, sampleRate: 48_000 }]
  if (format === 'dxv') {
    const pcm = input.hasAudio
      ? outputs.reduce((sum, a) => sum + Math.min(a.channels, 2) * a.sampleRate * PCM16_BYTES_PER_SAMPLE, 0) * seconds
      : 0
    return {
      min: (pixels * DXV_BITS_PER_PIXEL.min) / 8 + pcm,
      max: (pixels * DXV_BITS_PER_PIXEL.max) / 8 + pcm,
    }
  }
  if (isEditingFormat(format)) {
    const pcm = input.hasAudio
      ? outputs.reduce((sum, a) => sum + a.channels * a.sampleRate * PCM24_BYTES_PER_SAMPLE, 0) * seconds
      : 0
    const bytes = (pixels * EDITING_BITS_PER_PIXEL[quality]) / 8 + pcm
    return { min: bytes * 0.85, max: bytes * 1.15 }
  }
  const bpp = H264_BITS_PER_PIXEL[quality]
  const factor = format === 'h265' ? H265_SIZE_FACTOR : 1
  const audio = input.hasAudio ? ((VIDEO_AUDIO_BITRATE_KBPS * 1000) / 8) * seconds * outputs.length : 0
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
  prores: 60_000_000,
  dnxhr: 150_000_000,
  // Diukur Des 2026: 95–500 Mpx/dtk tergantung isi video.
  dxv: 90_000_000,
  copy: 150_000_000,
}

/** Banyaknya "pekerjaan" satu file dalam satuan TYPICAL_VIDEO_RATE. */
export function videoWorkUnits(input: VideoSizeInput): number {
  const { format, resolution, doubleRate } = effectiveEncode(input)
  if (format === 'copy') return input.inputSize
  return encodedPixelsPerSecond(input.video, resolution, doubleRate, input.screen) * Math.max(0, input.durationSec)
}
