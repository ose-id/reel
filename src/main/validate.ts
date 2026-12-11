import { statSync } from 'node:fs'
import { extname, isAbsolute } from 'node:path'
import { AUDIO_BITRATES, AUDIO_FORMATS, type AudioBitrate, type AudioFormat } from '../shared/formats'
import {
  type ConvertOptions,
  type OutputKind,
  type QueueItem,
  type StartQueueRequest,
  VIDEO_EXTENSIONS,
} from '../shared/types'
import {
  VIDEO_FORMATS,
  VIDEO_QUALITIES,
  VIDEO_RESOLUTIONS,
  type VideoFormat,
  type VideoQuality,
  type VideoResolution,
} from '../shared/video'

/** Semua data dari renderer dianggap tidak tepercaya dan divalidasi di sini. */
export class ValidationError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ValidationError'
  }
}

const MAX_ITEMS = 5_000
const MAX_PATH_LENGTH = 32_767

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function includes<T>(list: readonly T[], value: unknown): value is T {
  return list.includes(value as T)
}

function validatePathString(value: unknown, label: string): string {
  if (typeof value !== 'string' || value.length === 0 || value.length > MAX_PATH_LENGTH || value.includes('\0')) {
    throw new ValidationError(`${label} tidak valid.`)
  }
  if (!isAbsolute(value)) throw new ValidationError(`${label} harus berupa path absolut.`)
  return value
}

function statOrNull(path: string) {
  try {
    return statSync(path)
  } catch {
    return null
  }
}

export function validatePathList(value: unknown): string[] {
  if (!Array.isArray(value) || value.length > MAX_ITEMS) throw new ValidationError('Daftar file tidak valid.')
  return value.map((p) => validatePathString(p, 'Path file'))
}

/** Path file input: absolut, ada, dan berekstensi video yang didukung. */
export function validateInputFile(value: unknown): string {
  const path = validatePathString(value, 'Path file')
  if (!includes(VIDEO_EXTENSIONS, extname(path).toLowerCase())) {
    throw new ValidationError(`Bukan file video yang didukung (${VIDEO_EXTENSIONS.join(', ')}).`)
  }
  if (!statOrNull(path)?.isFile()) throw new ValidationError('File tidak ditemukan.')
  return path
}

export function validateDirectory(value: unknown, label = 'Folder'): string {
  const path = validatePathString(value, label)
  if (!statOrNull(path)?.isDirectory()) throw new ValidationError(`${label} tidak ditemukan.`)
  return path
}

const OUTPUT_KINDS: readonly OutputKind[] = ['audio', 'video']

function validateOptions(value: unknown): ConvertOptions {
  if (!isRecord(value)) throw new ValidationError('Opsi konversi tidak valid.')
  const { kind, format, bitrate, videoFormat, videoQuality, videoResolution, outputDir } = value
  if (!includes<OutputKind>(OUTPUT_KINDS, kind)) throw new ValidationError('Jenis hasil tidak valid.')
  if (!includes<AudioFormat>(AUDIO_FORMATS, format)) throw new ValidationError('Format audio tidak valid.')
  if (!includes<AudioBitrate>(AUDIO_BITRATES, bitrate)) throw new ValidationError('Bitrate tidak valid.')
  if (!includes<VideoFormat>(VIDEO_FORMATS, videoFormat)) throw new ValidationError('Format video tidak valid.')
  if (!includes<VideoQuality>(VIDEO_QUALITIES, videoQuality)) throw new ValidationError('Kualitas video tidak valid.')
  if (!includes<VideoResolution>(VIDEO_RESOLUTIONS, videoResolution)) {
    throw new ValidationError('Resolusi video tidak valid.')
  }
  return {
    kind,
    format,
    bitrate,
    videoFormat,
    videoQuality,
    videoResolution,
    outputDir: outputDir === null || outputDir === undefined ? null : validateDirectory(outputDir, 'Folder output'),
  }
}

/**
 * Validasi struktur request. Keberadaan tiap file input dicek ulang saat file
 * tersebut diproses, supaya satu file yang hilang tidak menggagalkan seluruh antrian.
 */
export function validateStartRequest(value: unknown): StartQueueRequest {
  if (!isRecord(value)) throw new ValidationError('Request tidak valid.')
  if (!Array.isArray(value.items) || value.items.length === 0 || value.items.length > MAX_ITEMS) {
    throw new ValidationError('Antrian kosong atau tidak valid.')
  }
  const ids = new Set<string>()
  const items: QueueItem[] = value.items.map((item) => {
    if (!isRecord(item) || typeof item.id !== 'string' || item.id.length === 0 || item.id.length > 100) {
      throw new ValidationError('Item antrian tidak valid.')
    }
    if (ids.has(item.id)) throw new ValidationError('ID item antrian duplikat.')
    ids.add(item.id)
    return { id: item.id, path: validatePathString(item.path, 'Path file') }
  })
  return { items, options: validateOptions(value.options) }
}
