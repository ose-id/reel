// Apa yang berkurang dari sumber dengan setelan sekarang, supaya diketahui sebelum menekan Mulai.
import type { ConvertOptions, QueueEntry } from './types'
import { effectiveVideoFormat, isEditingFormat, pixelInfo, type VideoFormat } from './video'

export type Warning =
  | { code: 'hdr' }
  | { code: 'bitDepth'; from: number; to: number }
  | { code: 'chroma'; from: string; to: string }
  | { code: 'tracks'; count: number }
  | { code: 'audioAac' }
  | { code: 'wav16' }

type Source = Pick<QueueEntry, 'video' | 'audioTracks' | 'tracks' | 'path'>

function outputBits(format: VideoFormat, options: ConvertOptions): number {
  if (format === 'prores') return 10
  if (format === 'dnxhr') return options.videoQuality === 'high' ? 10 : 8
  return format === 'h265' && options.videoDepth === '10' ? 10 : 8
}

/** Codec trek yang ikut dikonversi. */
function usedCodecs({ audioTracks, tracks }: Source): string[] {
  const indexes = tracks.length ? tracks : [0]
  return indexes.map((index) => audioTracks[index]?.codec ?? '').filter(Boolean)
}

function videoWarnings(source: Source, options: ConvertOptions): Warning[] {
  const warnings: Warning[] = []
  const format = effectiveVideoFormat(options.videoFormat, source.video, source.path)
  if (format !== 'copy' && source.video) {
    // Salin yang terpaksa encode memakai H.264 8-bit.
    const bits = options.videoFormat === 'copy' ? 8 : outputBits(format, options)
    const pixels = pixelInfo(source.video.pixelFormat)
    const chroma = isEditingFormat(format) ? '4:2:2' : '4:2:0'
    if (source.video.hdr) warnings.push({ code: 'hdr' })
    if (pixels && pixels.bits > bits) warnings.push({ code: 'bitDepth', from: pixels.bits, to: bits })
    // Perbandingan teks cukup: "4:4:4" > "4:2:2" > "4:2:0".
    if (pixels && pixels.chroma > chroma) warnings.push({ code: 'chroma', from: pixels.chroma, to: chroma })
  }
  if (!isEditingFormat(format)) {
    const codecs = usedCodecs(source)
    const becomesAac =
      options.videoFormat === 'copy' ? codecs.some((c) => c !== 'aac') : codecs.some((c) => c.startsWith('pcm_'))
    if (becomesAac) warnings.push({ code: 'audioAac' })
  }
  return warnings
}

export function lossWarnings(source: Source, options: ConvertOptions): Warning[] {
  const warnings: Warning[] = []
  // Hanya jika pengguna belum memilih trek; pilihan yang disengaja tidak perlu diingatkan.
  const omitted = source.tracks.length === 0 ? source.audioTracks.length - 1 : 0
  if (omitted > 0) warnings.push({ code: 'tracks', count: omitted })
  if (options.kind === 'video') return [...warnings, ...videoWarnings(source, options)]
  const highDepth = usedCodecs(source).some((codec) => /^pcm_[sf](24|32|64)/.test(codec))
  if (options.format === 'wav' && options.wavDepth === '16' && highDepth) warnings.push({ code: 'wav16' })
  return warnings
}
