import rules from '@shared/rules.json'
import type { AudioFormat } from '../bindings/AudioFormat'
import type { AudioStreamInfo } from '../bindings/AudioStreamInfo'

export type { AudioFormat, AudioStreamInfo }

export const AUDIO_FORMATS = ['mp3', 'm4a', 'wav', 'flac'] as const satisfies readonly AudioFormat[]

export const AUDIO_BITRATES = [128, 192, 320] as const
export type AudioBitrate = (typeof AUDIO_BITRATES)[number]

interface AudioFormatInfo {
  label: string
  /** true = tanpa kehilangan data (WAV, FLAC); bitrate diabaikan. */
  lossless: boolean
}

export const AUDIO_FORMAT_INFO: Record<AudioFormat, AudioFormatInfo> = {
  mp3: { label: 'MP3', lossless: false },
  m4a: { label: 'M4A', lossless: false },
  wav: { label: 'WAV', lossless: true },
  flac: { label: 'FLAC', lossless: true },
}

// PCM 16-bit stereo: 44,1 kHz = 176.400 byte/detik, 48 kHz = 192.000 byte/detik.
// Dipakai jika info trek audio tidak diketahui (mis. grafik perbandingan per menit).
const WAV_BYTES_PER_SEC = { min: 176_400, max: 192_000 }
// FLAC umumnya 50–70% dari ukuran WAV, tergantung isi audio.
const FLAC_RATIO = { min: 0.5, max: 0.7 }

// Aturan WAV dipakai bersama Rust (shared/rules.json).
const WAV = rules.audio.wav

/**
 * Bentuk audio di file WAV hasil: PCM 16-bit, maksimal stereo dan 48 kHz, agar bisa dibuka
 * semua player, editor, dan software lama. 5.1 di-downmix ke stereo; 88,2/176,4 kHz turun ke
 * 44,1 kHz dan 96/192 kHz ke 48 kHz. Mono dan sample rate ≤ 48 kHz dibiarkan apa adanya.
 * Harus sama dengan `Rules::wav_target` di Rust (diuji lewat shared/rules.cases.json).
 */
export function wavTarget(source: AudioStreamInfo): AudioStreamInfo {
  const sampleRate =
    source.sampleRate <= WAV.maxSampleRate ? source.sampleRate : source.sampleRate % 44_100 === 0 ? 44_100 : 48_000
  return { channels: Math.min(source.channels, WAV.maxChannels), sampleRate }
}

/** Ukuran data audio WAV (byte) untuk durasi tertentu. */
export function wavDataBytes(target: AudioStreamInfo, durationSec: number): number {
  return target.sampleRate * target.channels * WAV.bytesPerSample * Math.max(0, durationSec)
}

export interface SizeRange {
  min: number
  max: number
}

/**
 * Perkiraan ukuran file output (byte). Lossy dihitung dari bitrate. Lossless dihitung dari
 * channel & sample rate trek audio jika diketahui; tanpa itu dianggap stereo 44,1–48 kHz.
 */
export function estimateOutputSize(
  format: AudioFormat,
  bitrate: AudioBitrate,
  durationSec: number,
  audio: AudioStreamInfo | null = null,
): SizeRange {
  const seconds = Math.max(0, durationSec)
  if (format === 'wav') {
    if (audio) {
      const bytes = wavDataBytes(wavTarget(audio), seconds)
      return { min: bytes, max: bytes }
    }
    return { min: WAV_BYTES_PER_SEC.min * seconds, max: WAV_BYTES_PER_SEC.max * seconds }
  }
  if (format === 'flac') {
    // FLAC menyimpan channel & sample rate asli (tidak di-downmix seperti WAV).
    const pcm = audio
      ? { min: wavDataBytes(audio, seconds), max: wavDataBytes(audio, seconds) }
      : { min: WAV_BYTES_PER_SEC.min * seconds, max: WAV_BYTES_PER_SEC.max * seconds }
    return { min: pcm.min * FLAC_RATIO.min, max: pcm.max * FLAC_RATIO.max }
  }
  const bytes = ((bitrate * 1000) / 8) * seconds
  return { min: bytes, max: bytes }
}

/** Jumlahkan beberapa rentang ukuran (total antrian). */
export function sumSizeRanges(ranges: SizeRange[]): SizeRange {
  return ranges.reduce((total, range) => ({ min: total.min + range.min, max: total.max + range.max }), {
    min: 0,
    max: 0,
  })
}

/**
 * Kecepatan konversi tipikal (berapa kali lebih cepat dari durasi audio). Diukur
 * pada video 2 GB / 18 menit (MP3 ±114×, M4A ±36×, WAV ±600×, FLAC ±350×) lalu
 * dibulatkan ke bawah agar perkiraan tidak terlalu optimistis di komputer lebih
 * lambat. Saat antrian berjalan, diganti dengan kecepatan yang terukur.
 */
export const TYPICAL_SPEED: Record<AudioFormat, number> = { mp3: 90, m4a: 30, wav: 300, flac: 200 }
