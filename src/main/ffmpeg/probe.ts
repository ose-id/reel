import type { AudioStreamInfo } from '../../shared/formats'
import type { VideoStreamInfo } from '../../shared/video'
import { getFfprobePath } from './paths'
import { runProcess } from './process'

export interface MediaInfo {
  duration: number
  hasAudio: boolean
  /** Trek audio pertama (yang dikonversi); null jika tidak ada atau channel/sample rate tidak terbaca. */
  audio: AudioStreamInfo | null
  /** Codec trek audio pertama (mis. "aac", "ac3"), untuk menentukan perlu encode ulang atau tidak. */
  audioCodec: string | null
  /** Trek video pertama (bukan cover art); null jika tidak ada. */
  video: VideoStreamInfo | null
}

interface FfprobeStream {
  codec_type?: string
  codec_name?: string
  channels?: number
  sample_rate?: string
  width?: number
  height?: number
  sample_aspect_ratio?: string
  avg_frame_rate?: string
  r_frame_rate?: string
  field_order?: string
  color_transfer?: string
  pix_fmt?: string
  disposition?: { attached_pic?: number }
}

interface FfprobeOutput {
  format?: { duration?: string }
  streams?: FfprobeStream[]
}

const PROBE_ENTRIES = [
  'format=duration',
  'stream=codec_type,codec_name,channels,sample_rate,width,height,sample_aspect_ratio,avg_frame_rate,r_frame_rate,field_order,color_transfer,pix_fmt',
  'stream_disposition=attached_pic',
].join(':')

const INTERLACED_FIELD_ORDERS = ['tt', 'bb', 'tb', 'bt']
// PQ (HDR10, Dolby Vision) dan HLG (iPhone, kamera HP).
const HDR_TRANSFERS = ['smpte2084', 'arib-std-b67']

const positive = (value: unknown): number => {
  const n = Number(value)
  return Number.isFinite(n) && n > 0 ? n : 0
}

/** "30000/1001" → 29,97; "0/0" atau kosong → 0. */
export function parseRatio(value: string | undefined, separator = '/'): number {
  const [num, den] = (value ?? '').split(separator).map(Number)
  return num !== undefined && den !== undefined && den > 0 ? positive(num / den) : 0
}

function parseVideo(stream: FfprobeStream | undefined): VideoStreamInfo | null {
  const width = positive(stream?.width)
  const height = positive(stream?.height)
  if (!stream || !width || !height) return null
  return {
    codec: stream.codec_name ?? '',
    width,
    height,
    sampleAspect: parseRatio(stream.sample_aspect_ratio, ':') || 1,
    fps: parseRatio(stream.avg_frame_rate) || parseRatio(stream.r_frame_rate),
    interlaced: INTERLACED_FIELD_ORDERS.includes(stream.field_order ?? ''),
    progressive: stream.field_order === 'progressive',
    hdr: HDR_TRANSFERS.includes(stream.color_transfer ?? ''),
    pixelFormat: stream.pix_fmt ?? '',
  }
}

export function parseFfprobeJson(json: string): MediaInfo {
  const data = JSON.parse(json) as FfprobeOutput
  const streams = data.streams ?? []
  const firstAudio = streams.find((s) => s.codec_type === 'audio')
  // Cover art (mis. di MP4/MKV) tercatat sebagai stream video; bukan video sungguhan.
  const firstVideo = streams.find((s) => s.codec_type === 'video' && s.disposition?.attached_pic !== 1)
  const channels = positive(firstAudio?.channels)
  const sampleRate = positive(firstAudio?.sample_rate)
  return {
    duration: positive(data.format?.duration),
    hasAudio: firstAudio !== undefined,
    audio: channels && sampleRate ? { channels, sampleRate } : null,
    audioCodec: firstAudio?.codec_name ?? null,
    video: parseVideo(firstVideo),
  }
}

export async function probeMedia(path: string, signal?: AbortSignal): Promise<MediaInfo> {
  const stdout = await runProcess(
    getFfprobePath(),
    ['-v', 'error', '-show_entries', PROBE_ENTRIES, '-of', 'json', path],
    {
      signal,
    },
  )
  return parseFfprobeJson(stdout)
}
