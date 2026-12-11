import { existsSync, rmSync } from 'node:fs'
import { link, rename, rm } from 'node:fs/promises'
import { basename, dirname, extname } from 'node:path'
import { uniqueOutputPath } from '../files'
import { getFfmpegPath } from './paths'
import { runProcess } from './process'
import { ProgressParser } from './progress'

export interface ConversionJob {
  /** Path tujuan yang diinginkan (dari uniqueOutputPath). */
  outputPath: string
  /** Untuk menghitung progress; 0 = tidak diketahui. */
  durationSec: number
  /** Argumen ffmpeg yang menulis ke `partialPath` (lihat args.ts / videoArgs.ts). */
  buildArgs: (partialPath: string) => string[]
  /** Pemeriksaan hasil sebelum diberi nama akhir; lempar error jika hasil tidak layak. */
  verify?: (partialPath: string) => Promise<void>
}

interface ConvertCallbacks {
  onProgress?: (fraction: number) => void
  signal?: AbortSignal
}

const PARTIAL_SUFFIX = '.part'

/** File `.part` yang sedang ditulis, untuk dibersihkan saat aplikasi ditutup. */
const partialFiles = new Set<string>()

/**
 * Konversi satu file dan kembalikan path hasil akhir.
 *
 * ffmpeg menulis ke `<output>.part`; baru setelah sukses file itu diberi nama akhir.
 * Jadi file dengan nama normal selalu lengkap: kalau gagal, dibatalkan, atau
 * aplikasi mati di tengah jalan, yang tertinggal paling-paling hanya `.part`.
 */
export async function convertFile(job: ConversionJob, { onProgress, signal }: ConvertCallbacks = {}): Promise<string> {
  const partialPath = `${job.outputPath}${PARTIAL_SUFFIX}`
  const args = job.buildArgs(partialPath)
  const parser = new ProgressParser(job.durationSec, (fraction) => onProgress?.(fraction))

  partialFiles.add(partialPath)
  try {
    await runProcess(getFfmpegPath(), args, { signal, onStdout: (chunk) => parser.push(chunk) })
    await job.verify?.(partialPath)
    return await commitOutput(partialPath, job.outputPath)
  } catch (err) {
    await rm(partialPath, { force: true }).catch(() => {})
    throw err
  } finally {
    partialFiles.delete(partialPath)
  }
}

/**
 * Pindahkan file sementara ke nama akhir tanpa pernah menimpa file yang ada.
 * Hard link gagal dengan EEXIST jika nama sudah dipakai (atomik); untuk drive
 * tanpa hard link (FAT32/exFAT, mis. flashdisk) dipakai cek + rename.
 */
async function commitOutput(partialPath: string, desiredPath: string): Promise<string> {
  let target = desiredPath
  const nextFreeName = () => uniqueOutputPath(dirname(target), basename(target, extname(target)), extname(target))

  for (let attempt = 0; attempt < 100; attempt++) {
    try {
      await link(partialPath, target)
      await rm(partialPath, { force: true })
      return target
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === 'EEXIST') {
        target = nextFreeName()
        continue
      }
      if (existsSync(target)) {
        target = nextFreeName()
        continue
      }
      await rename(partialPath, target)
      return target
    }
  }
  throw new Error('Tidak bisa menentukan nama file output yang unik.')
}

/** Hapus semua file `.part` yang tersisa. Panggil setelah proses ffmpeg dimatikan. */
export function removePartialFilesSync(): void {
  for (const path of partialFiles) {
    try {
      rmSync(path, { force: true, maxRetries: 5, retryDelay: 100 })
    } catch {
      // File masih dikunci; tetap aman karena berakhiran .part, bukan nama hasil akhir.
    }
  }
  partialFiles.clear()
}
