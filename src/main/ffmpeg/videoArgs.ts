import type { AudioStreamInfo } from '../../shared/formats'
import {
  VIDEO_AUDIO_BITRATE_KBPS,
  VIDEO_CRF,
  VIDEO_RESOLUTION_LIMIT,
  type VideoQuality,
  type VideoResolution,
  type VideoStreamInfo,
} from '../../shared/video'

export interface VideoJob {
  inputPath: string
  /** File sementara milik aplikasi (lihat convertFile), jadi `-y` tidak pernah menimpa file pengguna. */
  outputPath: string
  hasAudio: boolean
  audio: AudioStreamInfo | null
  audioCodec: string | null
  video: VideoStreamInfo | null
}

interface EncodeOptions {
  codec: 'h264' | 'h265'
  quality: VideoQuality
  resolution: VideoResolution
}

// Pengganti "tanpa batas" di rumus scale; lebih besar dari resolusi video mana pun.
const NO_LIMIT = 100_000

/**
 * Filter `scale` dengan rumus yang sama seperti outputDimensions (shared/video.ts): piksel
 * persegi (DV/DVD anamorfik dilebarkan), sisi pendek ≤ batas, dimensi genap. Ditulis sebagai
 * ekspresi ffmpeg (bukan angka dari probe) karena rotasi video HP baru diterapkan ffmpeg
 * sebelum filter, sehingga iw/ih di sini sudah orientasi tampilan.
 */
export function scaleFilter(resolution: VideoResolution): string {
  const limit = VIDEO_RESOLUTION_LIMIT[resolution] ?? NO_LIMIT
  const landscape = 'gte(iw*sar,ih)'
  const width = `if(${landscape},trunc(min(${limit},ih)*iw*sar/ih/2)*2,trunc(min(${limit},iw*sar)/2)*2)`
  const height = `if(${landscape},trunc(min(${limit},ih)/2)*2,trunc(min(${limit},iw*sar)*ih/(iw*sar)/2)*2)`
  return `scale=w='${width}':h='${height}',setsar=1`
}

// HDR → SDR: linear → BT.709 lalu tonemap Hable, agar warna tidak pucat di layar biasa.
const HDR_TO_SDR = [
  'zscale=t=linear:npl=100',
  'format=gbrpf32le',
  'zscale=p=bt709',
  'tonemap=tonemap=hable:desat=0',
  'zscale=t=bt709:m=bt709:r=tv',
].join(',')

/** Rantai filter video: deinterlace → ukuran → HDR ke SDR → 8-bit 4:2:0 (diputar semua perangkat). */
function videoFilters(video: VideoStreamInfo | null, resolution: VideoResolution): string {
  // Deinterlace selalu ikut tanda per frame dari decoder (deint=interlaced, frame progresif
  // dilewatkan apa adanya), karena ffprobe-static tidak mengenali sebagian rekaman interlaced
  // (mis. DV). Jika probe yakin interlaced, semua frame di-deinterlace. send_frame: jumlah
  // frame tetap (50i → 25p), seperti rekaman progresif biasa.
  const filters = [`bwdif=mode=send_frame:parity=auto:deint=${video?.interlaced ? 'all' : 'interlaced'}`]
  // Skala dulu agar tonemap (berat, floating point) bekerja di gambar yang sudah kecil.
  filters.push(scaleFilter(resolution))
  if (video?.hdr) filters.push(HDR_TO_SDR)
  filters.push('format=yuv420p')
  return filters.join(',')
}

function encoderArgs({ codec, quality }: EncodeOptions, video: VideoStreamInfo | null): string[] {
  const crf = String(VIDEO_CRF[codec][quality])
  const args =
    codec === 'h264'
      ? ['-c:v', 'libx264', '-preset', 'fast', '-crf', crf, '-profile:v', 'high']
      : ['-c:v', 'libx265', '-preset', 'fast', '-crf', crf, '-tag:v', 'hvc1', '-x265-params', 'log-level=error']
  if (video?.hdr) args.push('-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709')
  return args
}

function aacArgs(audio: AudioStreamInfo | null): string[] {
  const args = ['-c:a', 'aac', '-b:a', `${VIDEO_AUDIO_BITRATE_KBPS}k`]
  if (audio && audio.channels > 2) args.push('-ac', '2')
  return args
}

const inputArgs = (job: VideoJob) => ['-hide_banner', '-nostdin', '-v', 'error', '-i', job.inputPath]
const mapArgs = (job: VideoJob) => ['-map', '0:v:0', ...(job.hasAudio ? ['-map', '0:a:0'] : [])]

// max_muxing_queue_size: rekaman kamera (MTS/AVI) sering punya audio yang mulai lebih lambat
// dari video; tanpa ini ffmpeg bisa gagal "Too many packets buffered".
const outputArgs = (job: VideoJob) => [
  ...['-movflags', '+faststart', '-max_muxing_queue_size', '9999', '-f', 'mp4'],
  ...['-progress', 'pipe:1', '-nostats', '-y', job.outputPath],
]

/** Encode ulang ke MP4 (H.264/H.265 + AAC). */
export function buildEncodeVideoArgs(job: VideoJob, options: EncodeOptions): string[] {
  return [
    ...inputArgs(job),
    ...mapArgs(job),
    ...['-vf', videoFilters(job.video, options.resolution)],
    ...encoderArgs(options, job.video),
    ...(job.hasAudio ? aacArgs(job.audio) : []),
    ...outputArgs(job),
  ]
}

/**
 * Salin video apa adanya ke MP4 (tanpa encode ulang: cepat, kualitas sama persis).
 * Hanya untuk H.264/H.265 (lihat canCopyVideo). Audio AAC ikut disalin; lainnya (AC-3 dari
 * camcorder, PCM) di-encode ke AAC karena tidak semua perangkat bisa memutarnya di MP4.
 */
export function buildCopyVideoArgs(job: VideoJob): string[] {
  const audio = job.audioCodec === 'aac' ? ['-c:a', 'copy'] : aacArgs(job.audio)
  return [
    ...inputArgs(job),
    ...mapArgs(job),
    '-c:v',
    'copy',
    // Tag hvc1 agar HEVC terbaca di perangkat Apple dan Windows.
    ...(job.video?.codec === 'hevc' ? ['-tag:v', 'hvc1'] : []),
    ...(job.hasAudio ? audio : []),
    ...outputArgs(job),
  ]
}
