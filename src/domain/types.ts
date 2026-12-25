// Tipe lintas frontend ↔ Rust berasal dari `src/bindings/` (dihasilkan dari src-tauri/src/model.rs).
import rules from '@shared/rules.json'
import type { ConvertOptions as RawConvertOptions } from '../bindings/ConvertOptions'
import type { JobStatus } from '../bindings/JobStatus'
import type { Message } from '../bindings/Message'
import type { ProbedFile } from '../bindings/ProbedFile'
import type { StartQueueRequest as RawStartQueueRequest } from '../bindings/StartQueueRequest'
import type { AudioBitrate } from './audio'

export type { AudioTrackInfo } from '../bindings/AudioTrackInfo'
export type { ExpandResult } from '../bindings/ExpandResult'
export type { JobUpdate } from '../bindings/JobUpdate'
export type { OutputKind } from '../bindings/OutputKind'
export type { ProbeResult } from '../bindings/ProbeResult'
export type { QueueSummary } from '../bindings/QueueSummary'
export type { RejectedFile } from '../bindings/RejectedFile'
export type { TrackMode } from '../bindings/TrackMode'
export type { JobStatus, Message, ProbedFile }

export interface SizeRange {
  min: number
  max: number
}

/** Satu file di antrian UI. */
export interface QueueEntry extends ProbedFile {
  id: string
  status: JobStatus
  progress: number
  error?: Message
  /** Keterangan dari Rust, mis. mode salin yang terpaksa encode ulang. */
  note?: Message
  /** Trek audio terpilih (0 = pertama); kosong = trek pertama saja. */
  tracks: number[]
  /** Potongan rekaman yang digabung menjadi baris ini, berurutan. */
  chunks?: ProbedFile[]
  /** Setelan yang dipakai saat selesai (lihat `settingsKey`). */
  doneKey?: string
  outputPath?: string
  /** Jumlah file hasil jika trek dipisah. */
  outputCount?: number
  outputSize?: number
  /** Waktu (ms epoch) mulai & selesai diproses, untuk ETA dan kecepatan terukur. */
  startedAt?: number
  finishedAt?: number
}

/** Di UI bitrate dibatasi ke pilihan yang ada; di Rust divalidasi terhadap rules.json. */
export type ConvertOptions = Omit<RawConvertOptions, 'bitrate'> & { bitrate: AudioBitrate }
export type StartQueueRequest = Omit<RawStartQueueRequest, 'options'> & { options: ConvertOptions }

/** Format umum + rekaman kamera/camcorder. */
export const VIDEO_EXTENSIONS: readonly string[] = rules.videoExtensions
