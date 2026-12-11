import { existsSync } from 'node:fs'
import { basename, dirname, extname, join } from 'node:path'

/**
 * Cari path output yang belum ada: `nama.mp3`, lalu `nama (1).mp3`, `nama (2).mp3`, dst.
 * File yang sudah ada tidak pernah ditimpa.
 */
export function uniqueOutputPath(
  dir: string,
  baseName: string,
  extension: string,
  exists: (path: string) => boolean = existsSync,
): string {
  let candidate = join(dir, `${baseName}${extension}`)
  for (let i = 1; exists(candidate); i++) {
    candidate = join(dir, `${baseName} (${i})${extension}`)
  }
  return candidate
}

/** Path output untuk satu input: nama sama, ekstensi baru, di `outputDir` atau folder asli. */
export function resolveOutputPath(inputPath: string, extension: string, outputDir: string | null): string {
  const base = basename(inputPath, extname(inputPath))
  return uniqueOutputPath(outputDir ?? dirname(inputPath), base, extension)
}
