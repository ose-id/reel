import { statSync } from 'node:fs'
import { basename, dirname } from 'node:path'
import { AUDIO_FORMAT_INFO } from '../shared/formats'
import type { ConvertOptions, JobUpdate, ProbeResult, QueueSummary, StartQueueRequest } from '../shared/types'
import { canCopyVideo } from '../shared/video'
import { buildExtractAudioArgs } from './ffmpeg/args'
import { type ConversionJob, convertFile } from './ffmpeg/convert'
import { type MediaInfo, probeMedia } from './ffmpeg/probe'
import { CancelledError } from './ffmpeg/process'
import { buildCopyVideoArgs, buildEncodeVideoArgs, type VideoJob } from './ffmpeg/videoArgs'
import { resolveOutputPath } from './files'
import { validateInputFile } from './validate'

const PROGRESS_THROTTLE_MS = 100
const VIDEO_EXTENSION = '.mp4'

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err)
}

/** Cek tiap file: ekstensi video didukung, bisa dibaca ffprobe, dan punya trek video atau audio. */
export async function probeFiles(paths: string[]): Promise<ProbeResult> {
  const result: ProbeResult = { accepted: [], rejected: [] }
  for (const path of paths) {
    const name = basename(path)
    try {
      validateInputFile(path)
      const info = await probeMedia(path)
      if (!info.hasAudio && !info.video) throw new Error('File tidak memiliki trek video maupun audio.')
      result.accepted.push({
        path,
        name,
        size: statSync(path).size,
        duration: info.duration,
        hasAudio: info.hasAudio,
        audio: info.audio,
        video: info.video,
      })
    } catch (err) {
      result.rejected.push({ path, name, reason: errorMessage(err) })
    }
  }
  return result
}

/**
 * Pastikan MP4 hasil layak sebelum diberi nama akhir: ada trek video (dan audio jika sumber
 * punya), dan durasinya tidak terpotong. Menangkap hasil "sukses" yang sebenarnya tidak utuh.
 */
async function verifyVideoOutput(partialPath: string, source: MediaInfo, signal: AbortSignal): Promise<void> {
  const output = await probeMedia(partialPath, signal)
  if (!output.video) throw new Error('Hasil konversi tidak berisi video.')
  if (source.hasAudio && !output.hasAudio) throw new Error('Hasil konversi kehilangan audio.')
  if (source.duration > 0 && output.duration < source.duration * 0.9 - 1) {
    throw new Error(
      `Hasil konversi tidak lengkap (${output.duration.toFixed(1)} dari ${source.duration.toFixed(1)} detik).`,
    )
  }
}

interface JobResult {
  outputPath: string
  note?: string
}

type RunConversion = (job: ConversionJob) => Promise<string>

async function convertToVideo(
  inputPath: string,
  info: MediaInfo,
  options: ConvertOptions,
  signal: AbortSignal,
  run: RunConversion,
): Promise<JobResult> {
  if (!info.video) throw new Error('File tidak memiliki trek video.')
  const desiredPath = resolveOutputPath(inputPath, VIDEO_EXTENSION, options.outputDir)
  const job = (partialPath: string): VideoJob => ({ ...info, inputPath, outputPath: partialPath })
  const base = {
    outputPath: desiredPath,
    durationSec: info.duration,
    verify: (p: string) => verifyVideoOutput(p, info, signal),
  }

  if (options.videoFormat === 'copy') {
    if (canCopyVideo(info.video, inputPath)) {
      try {
        return { outputPath: await run({ ...base, buildArgs: (p) => buildCopyVideoArgs(job(p)) }) }
      } catch (err) {
        if (err instanceof CancelledError || signal.aborted) throw err
        // Salin gagal (mis. timestamp rusak di file kamera): ulangi dengan encode H.264.
      }
    }
    const outputPath = await run({
      ...base,
      buildArgs: (p) => buildEncodeVideoArgs(job(p), { codec: 'h264', quality: 'balanced', resolution: 'source' }),
    })
    return { outputPath, note: `Video ${info.video.codec || 'ini'} tidak bisa disalin, jadi di-encode ulang ke H.264.` }
  }

  const encode = { codec: options.videoFormat, quality: options.videoQuality, resolution: options.videoResolution }
  return { outputPath: await run({ ...base, buildArgs: (p) => buildEncodeVideoArgs(job(p), encode) }) }
}

async function convertToAudio(
  inputPath: string,
  info: MediaInfo,
  options: ConvertOptions,
  run: RunConversion,
): Promise<JobResult> {
  if (!info.hasAudio) throw new Error('Video tidak memiliki trek audio.')
  const { format, bitrate, outputDir } = options
  const outputPath = await run({
    outputPath: resolveOutputPath(inputPath, AUDIO_FORMAT_INFO[format].extension, outputDir),
    durationSec: info.duration,
    buildArgs: (p) =>
      buildExtractAudioArgs({
        inputPath,
        outputPath: p,
        format,
        bitrate,
        durationSec: info.duration,
        audio: info.audio,
      }),
  })
  return { outputPath }
}

/** Menjalankan antrian secara berurutan, satu file sekaligus. */
export class QueueRunner {
  private controller: AbortController | null = null

  get running(): boolean {
    return this.controller !== null
  }

  async run(request: StartQueueRequest, emit: (update: JobUpdate) => void): Promise<QueueSummary> {
    if (this.controller) throw new Error('Antrian sedang berjalan.')
    const controller = new AbortController()
    this.controller = controller
    const { options } = request
    const summary: QueueSummary = { succeeded: 0, failed: 0, cancelled: 0, lastOutputDir: null }

    try {
      for (const item of request.items) {
        if (controller.signal.aborted) {
          summary.cancelled++
          emit({ id: item.id, status: 'cancelled', progress: 0 })
          continue
        }

        emit({ id: item.id, status: 'processing', progress: 0 })
        let lastEmit = 0
        const run: RunConversion = (job) =>
          convertFile(job, {
            signal: controller.signal,
            onProgress: (progress) => {
              const now = Date.now()
              if (progress < 1 && now - lastEmit < PROGRESS_THROTTLE_MS) return
              lastEmit = now
              emit({ id: item.id, status: 'processing', progress })
            },
          })

        try {
          const inputPath = validateInputFile(item.path)
          // Info file di-probe ulang di main process; data dari renderer tidak dipercaya.
          const info = await probeMedia(inputPath, controller.signal)
          const { outputPath, note } =
            options.kind === 'video'
              ? await convertToVideo(inputPath, info, options, controller.signal, run)
              : await convertToAudio(inputPath, info, options, run)

          summary.succeeded++
          summary.lastOutputDir = dirname(outputPath)
          emit({ id: item.id, status: 'done', progress: 1, outputPath, outputSize: statSync(outputPath).size, note })
        } catch (err) {
          if (err instanceof CancelledError || controller.signal.aborted) {
            summary.cancelled++
            emit({ id: item.id, status: 'cancelled', progress: 0 })
          } else {
            summary.failed++
            emit({ id: item.id, status: 'failed', progress: 0, error: errorMessage(err) })
          }
        }
      }
    } finally {
      this.controller = null
    }
    return summary
  }

  /** Hentikan proses yang sedang berjalan dan batalkan sisa antrian. */
  cancel(): void {
    this.controller?.abort()
  }
}
