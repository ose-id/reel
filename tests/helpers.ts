import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { readdir } from 'node:fs/promises'
import { join } from 'node:path'
import { getFfmpegPath } from '../src/main/ffmpeg/paths'
import { runProcess } from '../src/main/ffmpeg/process'

export const ffmpeg = getFfmpegPath()

/** Decode seluruh file; `-xerror` membuat ffmpeg gagal pada satu error decode pun (file korup). */
export async function expectDecodesCleanly(path: string) {
  await runProcess(ffmpeg, ['-hide_banner', '-v', 'error', '-xerror', '-i', path, '-f', 'null', '-'])
}

/** Semua file di bawah `root`, rekursif. */
export async function listFiles(root: string): Promise<string[]> {
  return (await readdir(root, { recursive: true, withFileTypes: true }))
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name))
}

/** Sidik jari isi file, untuk memastikan file sumber tidak berubah. */
export function sha256(path: string): string {
  return createHash('sha256').update(readFileSync(path)).digest('hex')
}
