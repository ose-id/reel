import {
  type AudioBitrate,
  type AudioFormat,
  type AudioStreamInfo,
  WAV_RF64_THRESHOLD_BYTES,
  wavDataBytes,
  wavTarget,
} from '../../shared/formats'

export interface ExtractAudioJob {
  inputPath: string
  /** File sementara milik aplikasi (lihat convertFile), jadi `-y` tidak pernah menimpa file pengguna. */
  outputPath: string
  format: AudioFormat
  bitrate: AudioBitrate
  /** Dari ffprobe; 0 = tidak diketahui. */
  durationSec: number
  /** Trek audio pertama dari ffprobe; null = tidak diketahui. */
  audio: AudioStreamInfo | null
}

/** WAV standar: PCM 16-bit, maks. stereo 48 kHz, header 44 byte tanpa metadata. Lihat wavTarget. */
function wavArgs(audio: AudioStreamInfo | null, durationSec: number): string[] {
  const args = ['-c:a', 'pcm_s16le']
  if (audio) {
    const target = wavTarget(audio)
    if (target.channels !== audio.channels) args.push('-ac', String(target.channels))
    if (target.sampleRate !== audio.sampleRate) args.push('-ar', String(target.sampleRate))
  }
  // Tanpa info yang cukup untuk menghitung ukuran, pilih aman: RF64 jika ternyata > 4 GiB.
  const bytes = audio && durationSec > 0 ? wavDataBytes(wavTarget(audio), durationSec) : Number.POSITIVE_INFINITY
  if (bytes > WAV_RF64_THRESHOLD_BYTES) args.push('-rf64', 'auto')
  // Metadata ditulis ffmpeg sebagai chunk LIST/INFO (judul non-ASCII bisa tampil aneh di
  // sebagian aplikasi); tanpa itu dan tanpa tag encoder, header jadi bentuk standar 44 byte.
  args.push('-map_metadata', '-1', '-fflags', '+bitexact', '-f', 'wav')
  return args
}

/**
 * Argumen encoder + muxer per format output. Muxer (`-f`) ditulis eksplisit karena
 * ffmpeg menulis ke file sementara `.part` yang ekstensinya tidak bisa ditebak.
 */
function codecArgs(job: ExtractAudioJob): string[] {
  switch (job.format) {
    case 'mp3':
      return ['-c:a', 'libmp3lame', '-b:a', `${job.bitrate}k`, '-f', 'mp3']
    case 'm4a':
      return ['-c:a', 'aac', '-b:a', `${job.bitrate}k`, '-movflags', '+faststart', '-f', 'ipod']
    case 'wav':
      return wavArgs(job.audio, job.durationSec)
    case 'flac':
      return ['-c:a', 'flac', '-f', 'flac']
  }
}

/** Ambil trek audio pertama dari video. */
export function buildExtractAudioArgs(job: ExtractAudioJob): string[] {
  return [
    ...['-hide_banner', '-nostdin', '-v', 'error'],
    ...['-i', job.inputPath, '-map', '0:a:0', '-vn'],
    ...codecArgs(job),
    ...['-progress', 'pipe:1', '-nostats', '-y', job.outputPath],
  ]
}
