import type { SizeRange } from '@domain/types'
import type { VideoStreamInfo } from '@domain/video'
import { t } from '../i18n'

/** Angka dengan pemisah desimal sesuai bahasa aktif. */
const decimal = (value: string) => value.replace('.', t.value.decimal)

/** Rentang sesempit ini cukup ditampilkan sebagai satu angka. */
const isSingleValue = ({ min, max }: SizeRange) => max - min < max * 0.05

/** "±1,4 MB" untuk perkiraan tunggal, "5,3 MB–8,1 MB" untuk rentang. */
export function formatSizeRange({ min, max }: SizeRange): string {
  if (max <= 0) return '-'
  if (isSingleValue({ min, max })) return `±${formatBytes((min + max) / 2)}`
  return `${formatBytes(min)}–${formatBytes(max)}`
}

/** Angka MB tanpa satuan, untuk tabel ringkas: "1,4" atau "10,1–11,0". */
export function formatMegabytes({ min, max }: SizeRange): string {
  const mb = (bytes: number) => decimal((bytes / 1024 ** 2).toFixed(1))
  return isSingleValue({ min, max }) ? mb((min + max) / 2) : `${mb(min)}–${mb(max)}`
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
  return `${decimal(value.toFixed(digits))} ${units[unit]}`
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

/** Lama waktu ringkas: "<1 s", "45 s", "2 min 5 s", "1 h 3 min". */
export function formatEta(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '-'
  const { units } = t.value
  if (seconds < 1) return units.underSecond
  const total = Math.round(seconds)
  if (total < 60) return `${total} ${units.second}`
  const minutes = Math.floor(total / 60)
  const secs = total % 60
  if (minutes < 60) return secs ? `${minutes} ${units.minute} ${secs} ${units.second}` : `${minutes} ${units.minute}`
  const hours = Math.floor(minutes / 60)
  const mins = minutes % 60
  return mins ? `${hours} ${units.hour} ${mins} ${units.minute}` : `${hours} ${units.hour}`
}

/**
 * Ringkasan trek video seperti di kamera: "1920×1080 25i", "3840×2160 59,94p HDR".
 * Interlaced ditandai "i" agar jelas kenapa perlu di-deinterlace; jika ffprobe tidak
 * tahu (mis. DV), ditulis "25 fps" supaya tidak salah mengaku progresif.
 */
export function formatVideoInfo(video: VideoStreamInfo): string {
  const rate = decimal(Number(video.fps.toFixed(2)).toString())
  const scan = video.interlaced ? 'i' : video.progressive ? 'p' : ' fps'
  const fps = video.fps ? `${rate}${scan}` : ''
  return [`${video.width}×${video.height}`, fps, video.hdr ? 'HDR' : ''].filter(Boolean).join(' ')
}

export function fileName(path: string): string {
  return path.split(/[\\/]/).pop() ?? path
}
