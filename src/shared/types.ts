import type { AudioBitrate, AudioFormat, AudioStreamInfo } from './formats'
import type { VideoFormat, VideoQuality, VideoResolution, VideoStreamInfo } from './video'

/**
 * Ekstensi video yang diterima sebagai input: format umum + rekaman kamera/camcorder
 * (MTS/M2TS AVCHD, MOD/TOD JVC, DV, MXF kamera pro, MPG/VOB camcorder DVD, 3GP HP lama).
 */
export const VIDEO_EXTENSIONS = [
  '.mp4',
  '.mov',
  '.mkv',
  '.avi',
  '.webm',
  '.m4v',
  '.mts',
  '.m2ts',
  '.ts',
  '.mpg',
  '.mpeg',
  '.vob',
  '.mod',
  '.tod',
  '.dv',
  '.mxf',
  '.3gp',
  '.wmv',
  '.flv',
] as const

export type JobStatus = 'waiting' | 'processing' | 'done' | 'failed' | 'cancelled'

/** Hasil konversi: ambil audionya saja, atau jadikan video MP4. */
export type OutputKind = 'audio' | 'video'

export interface ConvertOptions {
  kind: OutputKind
  format: AudioFormat
  /** Hanya dipakai untuk format audio lossy (MP3, M4A). */
  bitrate: AudioBitrate
  videoFormat: VideoFormat
  /** Kualitas & resolusi diabaikan untuk mode salin. */
  videoQuality: VideoQuality
  videoResolution: VideoResolution
  /** null = folder yang sama dengan file asli. */
  outputDir: string | null
}

/** Hasil ffprobe untuk satu file yang akan masuk antrian. */
export interface ProbedFile {
  path: string
  name: string
  size: number
  duration: number
  hasAudio: boolean
  /** Trek audio yang akan dikonversi, untuk perkiraan ukuran WAV/FLAC; null = tidak diketahui. */
  audio: AudioStreamInfo | null
  /** Trek video pertama; null = tidak ada atau tidak terbaca. */
  video: VideoStreamInfo | null
}

export interface RejectedFile {
  path: string
  name: string
  reason: string
}

export interface ProbeResult {
  accepted: ProbedFile[]
  rejected: RejectedFile[]
}

export interface QueueItem {
  id: string
  path: string
}

export interface StartQueueRequest {
  items: QueueItem[]
  options: ConvertOptions
}

export interface JobUpdate {
  id: string
  status: JobStatus
  /** 0..1 */
  progress: number
  outputPath?: string
  /** Ukuran file hasil (byte), dikirim saat status 'done'. */
  outputSize?: number
  error?: string
  /** Keterangan untuk pengguna, mis. mode salin yang terpaksa encode ulang. */
  note?: string
}

export interface QueueSummary {
  succeeded: number
  failed: number
  cancelled: number
  /** Folder output terakhir yang berhasil ditulis, untuk tombol "Buka folder output". */
  lastOutputDir: string | null
}

/** API yang diekspos preload ke renderer sebagai `window.api`. */
export interface MediaConverterApi {
  selectFiles(): Promise<string[]>
  selectOutputDir(): Promise<string | null>
  /** Ambil path absolut dari File hasil drag & drop. */
  getPathForFile(file: File): string
  probeFiles(paths: string[]): Promise<ProbeResult>
  startQueue(request: StartQueueRequest): Promise<QueueSummary>
  cancel(): Promise<void>
  openFolder(dir: string): Promise<void>
  onJobUpdate(listener: (update: JobUpdate) => void): () => void
}

export const IPC = {
  selectFiles: 'dialog:select-files',
  selectOutputDir: 'dialog:select-output-dir',
  probeFiles: 'media:probe',
  startQueue: 'queue:start',
  cancel: 'queue:cancel',
  openFolder: 'shell:open-folder',
  jobUpdate: 'queue:job-update',
} as const
