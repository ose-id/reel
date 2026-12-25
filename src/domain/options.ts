// Opsi konversi: nilai awal, pembacaan opsi tersimpan, dan penanda "setelan ini sudah dipakai".
import { AUDIO_BITRATES, AUDIO_FORMAT_INFO, AUDIO_FORMATS } from './audio'
import type { ConvertOptions } from './types'
import { VIDEO_FORMATS, VIDEO_QUALITIES, VIDEO_RESOLUTIONS } from './video'

export const DEFAULT_OPTIONS: ConvertOptions = {
  kind: 'audio',
  format: 'mp3',
  bitrate: 192,
  videoFormat: 'h264',
  videoQuality: 'balanced',
  videoResolution: 'source',
  wavDepth: '16',
  trackMode: 'mix',
  videoDepth: '8',
  doubleRate: false,
  useGpu: false,
  saveReport: false,
  outputDir: null,
}

type ChoiceKey = {
  [K in keyof ConvertOptions]: K extends 'outputDir' | 'doubleRate' | 'useGpu' | 'saveReport' ? never : K
}[keyof ConvertOptions]

const CHOICES: { [K in ChoiceKey]: readonly ConvertOptions[K][] } = {
  kind: ['audio', 'video'],
  format: AUDIO_FORMATS,
  bitrate: AUDIO_BITRATES,
  videoFormat: VIDEO_FORMATS,
  videoQuality: VIDEO_QUALITIES,
  videoResolution: VIDEO_RESOLUTIONS,
  wavDepth: ['16', '24'],
  trackMode: ['mix', 'split'],
  videoDepth: ['8', '10'],
}

/** Opsi tersimpan bisa dari versi lama atau rusak, jadi tiap nilai diperiksa satu per satu. */
export function parseOptions(saved: unknown): ConvertOptions {
  const source = (typeof saved === 'object' && saved !== null ? saved : {}) as Record<string, unknown>
  const result: Record<string, unknown> = { ...DEFAULT_OPTIONS }
  for (const [key, choices] of Object.entries(CHOICES)) {
    if ((choices as readonly unknown[]).includes(source[key])) result[key] = source[key]
  }
  for (const key of ['doubleRate', 'useGpu', 'saveReport'] as const) {
    if (typeof source[key] === 'boolean') result[key] = source[key]
  }
  if (typeof source.outputDir === 'string') result.outputDir = source.outputDir
  return result as ConvertOptions
}

/**
 * Hal yang menentukan isi file hasil. Jika berbeda dari saat sebuah file selesai, file itu
 * layak dikonversi lagi. GPU dan laporan tidak mengubah format hasil, jadi tidak dihitung.
 */
export function settingsKey(options: ConvertOptions, tracks: readonly number[]): string {
  // Kosong dan [0] menghasilkan file yang sama.
  const audioTracks = [tracks.length ? tracks : [0], tracks.length > 1 ? options.trackMode : null]
  if (options.kind === 'audio') {
    const detail = AUDIO_FORMAT_INFO[options.format].lossless
      ? options.format === 'wav' && options.wavDepth
      : options.bitrate
    return JSON.stringify([options.format, detail, audioTracks, options.outputDir])
  }
  const { videoFormat, videoQuality, videoResolution, videoDepth, doubleRate } = options
  const encode =
    videoFormat === 'copy' ? [] : [videoQuality, videoResolution, doubleRate, videoFormat === 'h265' && videoDepth]
  return JSON.stringify([videoFormat, encode, audioTracks, options.outputDir])
}
