import { type ChildProcess, spawn } from 'node:child_process'

const active = new Set<ChildProcess>()

export class CancelledError extends Error {
  constructor() {
    super('Dibatalkan')
    this.name = 'CancelledError'
  }
}

class FfmpegError extends Error {
  constructor(
    message: string,
    readonly exitCode: number | null,
    readonly stderr: string,
  ) {
    super(message)
    this.name = 'FfmpegError'
  }
}

interface RunOptions {
  signal?: AbortSignal
  onStdout?: (chunk: string) => void
}

const STDERR_LIMIT = 8_000

/**
 * Jalankan binary dengan array argumen (tanpa shell), sehingga path dengan spasi
 * dan karakter non-ASCII aman. Resolve dengan stdout lengkap, kecuali jika
 * `onStdout` dipakai (stdout di-stream, tidak ditampung, agar hemat memori).
 */
export function runProcess(binary: string, args: string[], options: RunOptions = {}): Promise<string> {
  const { signal, onStdout } = options
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new CancelledError())
      return
    }

    const child = spawn(binary, args, { shell: false, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] })
    active.add(child)

    let stdout = ''
    let stderr = ''
    child.stdout.setEncoding('utf8')
    child.stderr.setEncoding('utf8')
    child.stdout.on('data', (chunk: string) => {
      if (onStdout) onStdout(chunk)
      else stdout += chunk
    })
    child.stderr.on('data', (chunk: string) => {
      stderr = (stderr + chunk).slice(-STDERR_LIMIT)
    })

    const onAbort = () => child.kill()
    signal?.addEventListener('abort', onAbort, { once: true })

    const finish = () => {
      active.delete(child)
      signal?.removeEventListener('abort', onAbort)
    }

    child.on('error', (err) => {
      finish()
      reject(new FfmpegError(`Gagal menjalankan ${binary}: ${err.message}`, null, stderr))
    })
    child.on('close', (code) => {
      finish()
      if (signal?.aborted) reject(new CancelledError())
      else if (code === 0) resolve(stdout)
      else reject(new FfmpegError(describeFfmpegError(stderr, code), code, stderr))
    })
  })
}

/** Ubah stderr ffmpeg menjadi pesan yang bisa dipahami pengguna. */
export function describeFfmpegError(stderr: string, code: number | null): string {
  const text = stderr.trim()
  if (/matches no streams/i.test(text)) return 'Video tidak memiliki trek audio.'
  if (/Invalid data found when processing input/i.test(text)) return 'File rusak atau bukan file media yang valid.'
  if (/No such file or directory/i.test(text)) return 'File tidak ditemukan.'
  if (/Permission denied/i.test(text)) return 'Tidak punya izin untuk membaca/menulis file.'
  if (/No space left on device/i.test(text)) return 'Ruang disk penuh.'
  const lastLines = text.split(/\r?\n/).filter(Boolean).slice(-3).join(' | ')
  return lastLines ? `FFmpeg gagal (kode ${code}): ${lastLines}` : `FFmpeg gagal (kode ${code}).`
}

/**
 * Matikan semua proses ffmpeg/ffprobe yang masih berjalan (dipakai saat aplikasi
 * ditutup). Resolve setelah semuanya benar-benar keluar, atau setelah `timeoutMs`.
 */
export function killAllProcesses(timeoutMs = 3000): Promise<void> {
  const children = [...active]
  const exited = children.map(
    (child) =>
      new Promise<void>((resolve) => {
        if (child.exitCode !== null || child.signalCode !== null) resolve()
        else child.once('close', () => resolve())
      }),
  )
  for (const child of children) child.kill()
  active.clear()
  return Promise.race([Promise.all(exited).then(() => {}), new Promise<void>((r) => setTimeout(r, timeoutMs))])
}

export function activeProcessCount(): number {
  return active.size
}
