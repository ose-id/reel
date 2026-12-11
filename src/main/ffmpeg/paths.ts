import ffmpegStatic from 'ffmpeg-static'
import ffprobeStatic from 'ffprobe-static'

/**
 * Setelah di-package, binary ada di app.asar.unpacked (lihat asarUnpack di
 * electron-builder.yml), tapi require() masih melaporkan path di dalam app.asar.
 */
export function toUnpackedPath(path: string): string {
  return path.replace(/([\\/])app\.asar([\\/])/, '$1app.asar.unpacked$2')
}

export function getFfmpegPath(): string {
  if (!ffmpegStatic) throw new Error('Binary ffmpeg tidak tersedia untuk platform ini.')
  return toUnpackedPath(ffmpegStatic)
}

export function getFfprobePath(): string {
  return toUnpackedPath(ffprobeStatic.path)
}
