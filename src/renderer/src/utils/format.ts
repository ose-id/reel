import type { SizeRange } from '@shared/formats'
import type { VideoStreamInfo } from '@shared/video'

/** "±1,4 MB" untuk perkiraan tunggal, "5,3 MB–8,1 MB" untuk rentang. */
export function formatSizeRange({ min, max }: SizeRange): string {
  if (max <= 0) return '-'
  if (max - min < max * 0.05) return `±${formatBytes((min + max) / 2)}`
  return `${formatBytes(min)}–${formatBytes(max)}`
}

/** Angka MB tanpa satuan, untuk tabel ringkas: "1,4" atau "10,1–11,0". */
export function formatMegabytes({ min, max }: SizeRange): string {
  const mb = (bytes: number) => (bytes / 1024 ** 2).toFixed(1).replace('.', ',')
  return max - min < max * 0.05 ? mb((min + max) / 2) : `${mb(min)}–${mb(max)}`
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '-'
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  let value = bytes
  let unit = 0
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024
    unit++
  }
  const digits = unit === 0 || value >= 100 ? 0 : 1
  return `${value.toFixed(digits).replace('.', ',')} ${units[unit]}`
}

export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '-'
  const total = Math.round(seconds)
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  const pad = (n: number) => String(n).padStart(2, '0')
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`
}

/** Lama waktu ringkas: "<1 dtk", "45 dtk", "2 mnt 5 dtk", "1 jam 3 mnt". */
export function formatEta(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '-'
  if (seconds < 1) return '<1 dtk'
  const total = Math.round(seconds)
  if (total < 60) return `${total} dtk`
  const minutes = Math.floor(total / 60)
  const secs = total % 60
  if (minutes < 60) return secs ? `${minutes} mnt ${secs} dtk` : `${minutes} mnt`
  const hours = Math.floor(minutes / 60)
  const mins = minutes % 60
  return mins ? `${hours} jam ${mins} mnt` : `${hours} jam`
}

/**
 * Ringkasan trek video seperti di kamera: "1920×1080 25i", "3840×2160 59,94p HDR".
 * Interlaced ditandai "i" agar jelas kenapa perlu di-deinterlace; jika ffprobe tidak
 * tahu (mis. DV), ditulis "25 fps" supaya tidak salah mengaku progresif.
 */
export function formatVideoInfo(video: VideoStreamInfo): string {
  const rate = Number(video.fps.toFixed(2)).toString().replace('.', ',')
  const scan = video.interlaced ? 'i' : video.progressive ? 'p' : ' fps'
  const fps = video.fps ? `${rate}${scan}` : ''
  return [`${video.width}×${video.height}`, fps, video.hdr ? 'HDR' : ''].filter(Boolean).join(' ')
}

export function fileName(path: string): string {
  return path.split(/[\\/]/).pop() ?? path
}
