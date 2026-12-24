// Tipe lintas frontend ↔ Rust berasal dari `src/bindings/` (dihasilkan dari src-tauri/src/model.rs).
import rules from '@shared/rules.json'
import type { ConvertOptions as RawConvertOptions } from '../bindings/ConvertOptions'
import type { StartQueueRequest as RawStartQueueRequest } from '../bindings/StartQueueRequest'
import type { AudioBitrate } from './formats'

export type { JobStatus } from '../bindings/JobStatus'
export type { JobUpdate } from '../bindings/JobUpdate'
export type { Message } from '../bindings/Message'
export type { OutputKind } from '../bindings/OutputKind'
export type { ProbedFile } from '../bindings/ProbedFile'
export type { ProbeResult } from '../bindings/ProbeResult'
export type { QueueSummary } from '../bindings/QueueSummary'
export type { RejectedFile } from '../bindings/RejectedFile'

/** Di UI bitrate dibatasi ke pilihan yang ada; di Rust divalidasi terhadap rules.json. */
export type ConvertOptions = Omit<RawConvertOptions, 'bitrate'> & { bitrate: AudioBitrate }
export type StartQueueRequest = Omit<RawStartQueueRequest, 'options'> & { options: ConvertOptions }

/** Format umum + rekaman kamera/camcorder. */
export const VIDEO_EXTENSIONS: readonly string[] = rules.videoExtensions
