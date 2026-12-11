import { describe, expect, test } from 'bun:test'
import { join } from 'node:path'
import { buildExtractAudioArgs, type ExtractAudioJob } from '../src/main/ffmpeg/args'
import { toUnpackedPath } from '../src/main/ffmpeg/paths'
import { parseFfprobeJson, parseRatio } from '../src/main/ffmpeg/probe'
import { describeFfmpegError } from '../src/main/ffmpeg/process'
import { ProgressParser } from '../src/main/ffmpeg/progress'
import { buildCopyVideoArgs, buildEncodeVideoArgs, scaleFilter, type VideoJob } from '../src/main/ffmpeg/videoArgs'
import { uniqueOutputPath } from '../src/main/files'
import { ValidationError, validateInputFile, validateStartRequest } from '../src/main/validate'
import {
  formatBytes,
  formatDuration,
  formatEta,
  formatSizeRange,
  formatVideoInfo,
} from '../src/renderer/src/utils/format'
import { estimateSeconds, estimateSize, measureRate, PER_FILE_OVERHEAD_SEC, planWork } from '../src/shared/estimate'
import {
  type AudioBitrate,
  type AudioFormat,
  estimateOutputSize,
  sumSizeRanges,
  TYPICAL_SPEED,
  wavTarget,
} from '../src/shared/formats'
import { formatSummary } from '../src/shared/summary'
import type { ConvertOptions, ProbedFile } from '../src/shared/types'
import { canCopyVideo, outputDimensions, VIDEO_CRF, type VideoStreamInfo } from '../src/shared/video'

describe('uniqueOutputPath', () => {
  test('pakai nama asli kalau belum ada', () => {
    expect(uniqueOutputPath('C:\\out', 'lagu', '.mp3', () => false)).toBe(join('C:\\out', 'lagu.mp3'))
  })

  test('menambah suffix (1), (2), dst. tanpa overwrite', () => {
    const taken = new Set([join('C:\\out', 'lagu.mp3'), join('C:\\out', 'lagu (1).mp3')])
    expect(uniqueOutputPath('C:\\out', 'lagu', '.mp3', (p) => taken.has(p))).toBe(join('C:\\out', 'lagu (2).mp3'))
  })
})

describe('ProgressParser', () => {
  test('menghitung progress dari out_time_ms (mikrodetik) / durasi', () => {
    const values: number[] = []
    const parser = new ProgressParser(10, (v) => values.push(v))
    parser.push('frame=1\nout_time_ms=2500')
    parser.push('000\nprogress=continue\nout_time_ms=5000000\r\n')
    parser.push('progress=end\n')
    expect(values).toEqual([0.25, 0.5, 1])
  })

  test('progress tidak melebihi 1 dan mengabaikan nilai tidak valid', () => {
    const values: number[] = []
    const parser = new ProgressParser(1, (v) => values.push(v))
    parser.push('out_time_ms=N/A\nout_time_ms=-5\nout_time_ms=9000000\n')
    expect(values).toEqual([1])
  })
})

describe('buildExtractAudioArgs', () => {
  const STEREO_48K = { channels: 2, sampleRate: 48_000 }
  const job = (overrides: Partial<ExtractAudioJob> = {}): ExtractAudioJob => ({
    inputPath: 'C:\\a b\\in.mp4',
    outputPath: 'C:\\a b\\out.x',
    format: 'mp3',
    bitrate: 192,
    durationSec: 60,
    audio: STEREO_48K,
    ...overrides,
  })
  const args = (format: AudioFormat, bitrate: AudioBitrate = 192) =>
    buildExtractAudioArgs(job({ format, bitrate })).join(' ')

  test('bagian umum: trek audio pertama, tanpa video, progress, -y ke output', () => {
    const list = buildExtractAudioArgs(job({ outputPath: 'C:\\a b\\out.mp3' }))
    expect(list).toContain('-hide_banner')
    expect(list.slice(-2)).toEqual(['-y', 'C:\\a b\\out.mp3'])
    expect(list.join(' ')).toContain('-map 0:a:0 -vn')
    expect(list.join(' ')).toContain('-progress pipe:1')
  })

  test('encoder per format', () => {
    expect(args('mp3', 320)).toContain('-c:a libmp3lame -b:a 320k')
    expect(args('m4a', 128)).toContain('-c:a aac -b:a 128k')
    expect(args('wav')).toContain('-c:a pcm_s16le')
    expect(args('wav')).not.toContain('-b:a')
    expect(args('flac')).toContain('-c:a flac')
  })

  test('muxer selalu eksplisit, karena output ditulis ke file .part', () => {
    expect(args('mp3')).toContain('-f mp3')
    expect(args('m4a')).toContain('-f ipod')
    expect(args('wav')).toContain('-f wav')
    expect(args('flac')).toContain('-f flac')
  })

  test('WAV: tanpa metadata & tag encoder agar header standar 44 byte', () => {
    expect(args('wav')).toContain('-map_metadata -1 -fflags +bitexact')
  })

  test('WAV: stereo ≤ 48 kHz tidak diubah; 5.1 / 96 kHz diturunkan ke stereo 48 kHz', () => {
    expect(args('wav')).not.toMatch(/-ac|-ar/)
    const surround = buildExtractAudioArgs(job({ format: 'wav', audio: { channels: 6, sampleRate: 96_000 } })).join(' ')
    expect(surround).toContain('-ac 2 -ar 48000')
    // Format lain tidak disentuh: FLAC menyimpan 5.1/hi-res apa adanya.
    expect(
      buildExtractAudioArgs(job({ format: 'flac', audio: { channels: 6, sampleRate: 96_000 } })).join(' '),
    ).not.toMatch(/-ac|-ar/)
  })

  test('WAV: RF64 hanya jika hasil bisa melebihi 4 GiB (atau ukurannya tidak bisa dihitung)', () => {
    const wav = (durationSec: number, audio: ExtractAudioJob['audio'] = STEREO_48K) =>
      buildExtractAudioArgs(job({ format: 'wav', durationSec, audio })).join(' ')
    expect(wav(3 * 3600)).not.toContain('-rf64')
    expect(wav(7 * 3600)).toContain('-rf64 auto')
    expect(wav(60, null)).toContain('-rf64 auto')
    expect(wav(0)).toContain('-rf64 auto')
  })
})

describe('wavTarget', () => {
  test('maks. stereo 48 kHz; 88,2/176,4 kHz turun ke 44,1 kHz', () => {
    expect(wavTarget({ channels: 1, sampleRate: 22_050 })).toEqual({ channels: 1, sampleRate: 22_050 })
    expect(wavTarget({ channels: 2, sampleRate: 44_100 })).toEqual({ channels: 2, sampleRate: 44_100 })
    expect(wavTarget({ channels: 6, sampleRate: 48_000 })).toEqual({ channels: 2, sampleRate: 48_000 })
    expect(wavTarget({ channels: 2, sampleRate: 88_200 })).toEqual({ channels: 2, sampleRate: 44_100 })
    expect(wavTarget({ channels: 8, sampleRate: 192_000 })).toEqual({ channels: 2, sampleRate: 48_000 })
  })
})

describe('estimateOutputSize', () => {
  test('lossy dihitung dari bitrate: 192 kbps × 60 detik = 1,44 MB', () => {
    expect(estimateOutputSize('mp3', 192, 60)).toEqual({ min: 1_440_000, max: 1_440_000 })
  })

  test('urutan ukuran: MP3 192 < FLAC < WAV, WAV ±7× MP3 192', () => {
    const mp3 = estimateOutputSize('mp3', 192, 60).max
    const flac = estimateOutputSize('flac', 192, 60)
    const wav = estimateOutputSize('wav', 192, 60)
    expect(mp3).toBeLessThan(flac.min)
    expect(flac.max).toBeLessThan(wav.min)
    expect(wav.min / mp3).toBeGreaterThan(7)
    expect(wav.min / mp3).toBeLessThan(8)
  })

  test('bitrate tidak memengaruhi format lossless', () => {
    expect(estimateOutputSize('wav', 128, 60)).toEqual(estimateOutputSize('wav', 320, 60))
  })

  test('dengan info trek audio: WAV pasti (mono separuh, 5.1 jadi stereo), FLAC ikut channel asli', () => {
    expect(estimateOutputSize('wav', 192, 60, { channels: 1, sampleRate: 44_100 })).toEqual({
      min: 5_292_000,
      max: 5_292_000,
    })
    expect(estimateOutputSize('wav', 192, 60, { channels: 6, sampleRate: 96_000 }).max).toBe(11_520_000)
    expect(estimateOutputSize('flac', 192, 60, { channels: 6, sampleRate: 48_000 }).max).toBeCloseTo(
      48_000 * 6 * 2 * 60 * 0.7,
    )
  })

  test('sumSizeRanges menjumlahkan min dan max', () => {
    expect(
      sumSizeRanges([
        { min: 1, max: 2 },
        { min: 3, max: 5 },
      ]),
    ).toEqual({ min: 4, max: 7 })
  })
})

const VIDEO_1080P: VideoStreamInfo = {
  codec: 'h264',
  width: 1920,
  height: 1080,
  sampleAspect: 1,
  fps: 30,
  interlaced: false,
  progressive: true,
  hdr: false,
  pixelFormat: 'yuv420p',
}

const OPTIONS: ConvertOptions = {
  kind: 'audio',
  format: 'mp3',
  bitrate: 192,
  videoFormat: 'h264',
  videoQuality: 'balanced',
  videoResolution: 'source',
  outputDir: null,
}

const probed = (overrides: Partial<ProbedFile> = {}): ProbedFile => ({
  path: 'C:\\v\\a.mp4',
  name: 'a.mp4',
  size: 100_000_000,
  duration: 600,
  hasAudio: true,
  audio: { channels: 2, sampleRate: 48_000 },
  video: VIDEO_1080P,
  ...overrides,
})

describe('perkiraan waktu konversi', () => {
  test('audio: overhead + durasi / kecepatan tipikal', () => {
    const plan = planWork(probed({ duration: 120 }), OPTIONS)
    expect(plan).toEqual({ key: 'audio:mp3', units: 120, typicalRate: TYPICAL_SPEED.mp3 })
    expect(estimateSeconds(plan)).toBeCloseTo(PER_FILE_OVERHEAD_SEC + 120 / TYPICAL_SPEED.mp3)
    expect(estimateSeconds({ ...plan, units: 0 })).toBe(PER_FILE_OVERHEAD_SEC)
  })

  test('M4A (encoder AAC) paling lambat, WAV paling cepat', () => {
    const seconds = (format: AudioFormat) => estimateSeconds(planWork(probed(), { ...OPTIONS, format }))
    expect(seconds('m4a')).toBeGreaterThan(seconds('mp3'))
    expect(seconds('mp3')).toBeGreaterThan(seconds('flac'))
    expect(seconds('flac')).toBeGreaterThan(seconds('wav'))
  })

  test('video: H.265 lebih lama dari H.264, salin paling cepat, 720p lebih cepat dari asli', () => {
    const seconds = (o: Partial<ConvertOptions>) =>
      estimateSeconds(planWork(probed(), { ...OPTIONS, kind: 'video', ...o }))
    expect(seconds({ videoFormat: 'h265' })).toBeGreaterThan(seconds({ videoFormat: 'h264' }))
    expect(seconds({ videoFormat: 'h264' })).toBeGreaterThan(seconds({ videoFormat: 'copy' }))
    expect(seconds({ videoResolution: '720' })).toBeLessThan(seconds({ videoResolution: 'source' }))
  })

  test('video yang tidak bisa disalin dihitung sebagai encode H.264', () => {
    const avi = probed({ path: 'C:\\v\\lama.avi' })
    expect(planWork(avi, { ...OPTIONS, kind: 'video', videoFormat: 'copy' }).key).toBe('video:h264')
    expect(planWork(probed(), { ...OPTIONS, kind: 'video', videoFormat: 'copy' }).key).toBe('video:copy')
  })

  test('measureRate adalah kebalikan dari estimateSeconds', () => {
    const plan = planWork(probed({ duration: 300 }), OPTIONS)
    expect(measureRate(plan, estimateSeconds(plan, 80))).toBeCloseTo(80)
    // Terlalu cepat/tidak valid untuk diukur.
    expect(measureRate(plan, PER_FILE_OVERHEAD_SEC)).toBeNull()
    expect(measureRate({ ...plan, units: 0 }, 5)).toBeNull()
  })
})

describe('video: ukuran gambar, salin, perkiraan ukuran', () => {
  test('outputDimensions: sisi pendek dibatasi, portrait, anamorfik, genap, tidak diperbesar', () => {
    const v = (o: Partial<VideoStreamInfo>) => ({ ...VIDEO_1080P, ...o })
    expect(outputDimensions(v({ width: 3840, height: 2160 }), '1080')).toEqual({ width: 1920, height: 1080 })
    expect(outputDimensions(v({ width: 2160, height: 3840 }), '720')).toEqual({ width: 720, height: 1280 })
    expect(outputDimensions(v({ width: 720, height: 576, sampleAspect: 64 / 45 }), 'source')).toEqual({
      width: 1024,
      height: 576,
    })
    expect(outputDimensions(v({ width: 641, height: 361 }), 'source')).toEqual({ width: 640, height: 360 })
    expect(outputDimensions(v({ width: 640, height: 360 }), '1080')).toEqual({ width: 640, height: 360 })
  })

  test('canCopyVideo: hanya H.264/HEVC 4:2:0 dari wadah dengan timestamp yang benar', () => {
    expect(canCopyVideo(VIDEO_1080P, 'C:\\a.MTS')).toBe(true)
    expect(canCopyVideo({ ...VIDEO_1080P, codec: 'hevc', pixelFormat: 'yuv420p10le' }, 'C:\\a.mov')).toBe(true)
    expect(canCopyVideo({ ...VIDEO_1080P, pixelFormat: 'yuv420p10le' }, 'C:\\a.mp4')).toBe(false)
    expect(canCopyVideo({ ...VIDEO_1080P, pixelFormat: 'yuv422p' }, 'C:\\a.mp4')).toBe(false)
    expect(canCopyVideo({ ...VIDEO_1080P, codec: 'mpeg2video' }, 'C:\\a.mpg')).toBe(false)
    expect(canCopyVideo(VIDEO_1080P, 'C:\\folder.mp4\\a.avi')).toBe(false)
    expect(canCopyVideo(null, 'C:\\a.mp4')).toBe(false)
  })

  test('perkiraan ukuran: salin ≈ ukuran sumber, H.265 < H.264, Kecil < Tinggi, 720p < asli', () => {
    const size = (o: Partial<ConvertOptions>) => estimateSize(probed(), { ...OPTIONS, kind: 'video', ...o }).max
    expect(estimateSize(probed(), { ...OPTIONS, kind: 'video', videoFormat: 'copy' })).toEqual({
      min: 90_000_000,
      max: 105_000_000,
    })
    expect(size({ videoFormat: 'h265' })).toBeLessThan(size({ videoFormat: 'h264' }))
    expect(size({ videoQuality: 'small' })).toBeLessThan(size({ videoQuality: 'high' }))
    expect(size({ videoResolution: '720' })).toBeLessThan(size({ videoResolution: 'source' }))
    // 10 menit 1080p30 H.264 seimbang: puluhan sampai ratusan MB, bukan GB.
    expect(size({})).toBeGreaterThan(50_000_000)
    expect(size({})).toBeLessThan(1_000_000_000)
  })
})

describe('buildEncodeVideoArgs / buildCopyVideoArgs', () => {
  const job = (o: Partial<VideoJob> = {}): VideoJob => ({
    inputPath: 'C:\\in.mts',
    outputPath: 'C:\\out.mp4.part',
    hasAudio: true,
    audio: { channels: 2, sampleRate: 48_000 },
    audioCodec: 'aac',
    video: VIDEO_1080P,
    ...o,
  })
  const encode = (o: Partial<VideoJob> = {}, codec: 'h264' | 'h265' = 'h264') =>
    buildEncodeVideoArgs(job(o), { codec, quality: 'balanced', resolution: '1080' }).join(' ')

  test('H.264/H.265 dengan CRF per kualitas, 8-bit 4:2:0, MP4 faststart, ke file .part', () => {
    expect(encode()).toContain(`-c:v libx264 -preset fast -crf ${VIDEO_CRF.h264.balanced}`)
    expect(encode({}, 'h265')).toContain(`-c:v libx265 -preset fast -crf ${VIDEO_CRF.h265.balanced} -tag:v hvc1`)
    expect(encode()).toContain('format=yuv420p')
    expect(encode()).toContain('-movflags +faststart')
    expect(encode()).toContain('-f mp4')
    expect(encode().endsWith('-y C:\\out.mp4.part')).toBe(true)
  })

  test('hanya trek video & audio pertama; tanpa audio tidak ada -map audio maupun encoder audio', () => {
    expect(encode()).toContain('-map 0:v:0 -map 0:a:0')
    const silent = encode({ hasAudio: false, audio: null, audioCodec: null })
    expect(silent).not.toContain('0:a')
    expect(silent).not.toContain('-c:a')
  })

  test('5.1 di-downmix ke stereo; HDR di-tonemap dan ditandai BT.709; interlaced: deinterlace semua frame', () => {
    expect(encode({ audio: { channels: 6, sampleRate: 48_000 } })).toContain('-c:a aac -b:a 192k -ac 2')
    expect(encode()).not.toContain('-ac')
    expect(encode({ video: { ...VIDEO_1080P, hdr: true } })).toContain('tonemap=tonemap=hable')
    expect(encode({ video: { ...VIDEO_1080P, hdr: true } })).toContain('-color_trc bt709')
    expect(encode()).not.toContain('tonemap')
    expect(encode({ video: { ...VIDEO_1080P, interlaced: true } })).toContain(
      'bwdif=mode=send_frame:parity=auto:deint=all',
    )
    // Tetap ada deinterlace per-frame untuk rekaman yang tidak dikenali ffprobe (mis. DV).
    expect(encode()).toContain('deint=interlaced')
  })

  test('salin: video copy (+hvc1 untuk HEVC), AAC ikut disalin, codec audio lain jadi AAC', () => {
    const copy = (o: Partial<VideoJob> = {}) => buildCopyVideoArgs(job(o)).join(' ')
    expect(copy()).toContain('-c:v copy -c:a copy')
    expect(copy()).not.toContain('-vf')
    expect(copy({ audioCodec: 'ac3', audio: { channels: 6, sampleRate: 48_000 } })).toContain(
      '-c:v copy -c:a aac -b:a 192k -ac 2',
    )
    expect(copy({ video: { ...VIDEO_1080P, codec: 'hevc' } })).toContain('-c:v copy -tag:v hvc1')
  })

  test('scaleFilter: ekspresi dalam kutip agar koma tidak dibaca sebagai pemisah filter', () => {
    expect(scaleFilter('720')).toMatch(/^scale=w='[^']+':h='[^']+',setsar=1$/)
    expect(scaleFilter('720')).toContain('min(720,ih)')
  })
})

describe('toUnpackedPath', () => {
  test('mengganti app.asar menjadi app.asar.unpacked', () => {
    expect(toUnpackedPath('C:\\App\\resources\\app.asar\\node_modules\\ffmpeg-static\\ffmpeg.exe')).toBe(
      'C:\\App\\resources\\app.asar.unpacked\\node_modules\\ffmpeg-static\\ffmpeg.exe',
    )
  })

  test('tidak mengubah path yang sudah unpacked atau path dev', () => {
    const unpacked = 'C:\\App\\resources\\app.asar.unpacked\\x\\ffmpeg.exe'
    expect(toUnpackedPath(unpacked)).toBe(unpacked)
    expect(toUnpackedPath('C:\\proj\\node_modules\\ffmpeg-static\\ffmpeg.exe')).toBe(
      'C:\\proj\\node_modules\\ffmpeg-static\\ffmpeg.exe',
    )
  })
})

describe('parseFfprobeJson', () => {
  const json = (streams: object[]) => JSON.stringify({ format: { duration: '12.5' }, streams })

  test('membaca durasi, keberadaan audio, dan channel/sample rate trek audio pertama', () => {
    const streams = [
      { codec_type: 'video' },
      { codec_type: 'audio', channels: 6, sample_rate: '48000' },
      { codec_type: 'audio', channels: 2, sample_rate: '44100' },
    ]
    expect(parseFfprobeJson(json(streams))).toMatchObject({
      duration: 12.5,
      hasAudio: true,
      audio: { channels: 6, sampleRate: 48_000 },
    })
    expect(parseFfprobeJson(json([{ codec_type: 'video' }]))).toMatchObject({ hasAudio: false, audio: null })
  })

  test('membaca info video kamera: fps pecahan, interlaced, HDR, SAR anamorfik; cover art diabaikan', () => {
    const streams = [
      { codec_type: 'video', codec_name: 'mjpeg', width: 600, height: 600, disposition: { attached_pic: 1 } },
      {
        codec_type: 'video',
        codec_name: 'h264',
        width: 1920,
        height: 1080,
        sample_aspect_ratio: '4:3',
        avg_frame_rate: '30000/1001',
        field_order: 'tt',
        color_transfer: 'arib-std-b67',
        pix_fmt: 'yuv420p',
      },
      { codec_type: 'audio', codec_name: 'ac3', channels: 6, sample_rate: '48000' },
    ]
    expect(parseFfprobeJson(json(streams))).toMatchObject({
      audioCodec: 'ac3',
      video: {
        codec: 'h264',
        width: 1920,
        height: 1080,
        sampleAspect: 4 / 3,
        interlaced: true,
        hdr: true,
        pixelFormat: 'yuv420p',
      },
    })
    expect(parseFfprobeJson(json(streams)).video?.fps).toBeCloseTo(29.97, 2)
    // avg_frame_rate kosong → pakai r_frame_rate; SAR "0:1" (tidak diketahui) → 1.
    const fallback = [
      {
        codec_type: 'video',
        width: 2,
        height: 2,
        avg_frame_rate: '0/0',
        r_frame_rate: '25/1',
        sample_aspect_ratio: '0:1',
      },
    ]
    expect(parseFfprobeJson(json(fallback)).video).toMatchObject({
      fps: 25,
      sampleAspect: 1,
      interlaced: false,
      progressive: false,
    })
    expect(parseFfprobeJson(json([{ codec_type: 'audio' }])).video).toBeNull()
  })

  test('parseRatio', () => {
    expect(parseRatio('30000/1001')).toBeCloseTo(29.97, 2)
    expect(parseRatio('0/0')).toBe(0)
    expect(parseRatio(undefined)).toBe(0)
    expect(parseRatio('64:45', ':')).toBeCloseTo(1.4222, 3)
  })

  test('trek audio tanpa channel/sample rate yang valid: tetap diterima, info audio null', () => {
    expect(parseFfprobeJson(json([{ codec_type: 'audio', sample_rate: '0' }]))).toMatchObject({
      hasAudio: true,
      audio: null,
    })
  })
})

describe('describeFfmpegError', () => {
  test('menerjemahkan error umum', () => {
    expect(describeFfmpegError("Stream map '0:a:0' matches no streams.", 1)).toBe('Video tidak memiliki trek audio.')
    expect(describeFfmpegError('blah\nsomething odd', 1)).toBe('FFmpeg gagal (kode 1): blah | something odd')
  })
})

describe('validasi input renderer', () => {
  const base = {
    items: [{ id: 'a', path: 'C:\\x.mp4' }],
    options: OPTIONS,
  }

  test('request valid diterima', () => {
    expect(validateStartRequest(base)).toEqual(base as never)
    const video = { ...base, options: { ...OPTIONS, kind: 'video', videoFormat: 'copy', videoResolution: '720' } }
    expect(validateStartRequest(video)).toEqual(video as never)
  })

  test('opsi tidak valid ditolak', () => {
    const withOption = (o: Record<string, unknown>) => () =>
      validateStartRequest({ ...base, options: { ...OPTIONS, ...o } })
    expect(withOption({ format: 'exe' })).toThrow('Format audio')
    expect(withOption({ bitrate: 999 })).toThrow('Bitrate')
    expect(withOption({ kind: 'gambar' })).toThrow('Jenis hasil')
    expect(withOption({ videoFormat: 'av1' })).toThrow('Format video')
    expect(withOption({ videoQuality: 'ultra' })).toThrow('Kualitas video')
    expect(withOption({ videoResolution: '4320' })).toThrow('Resolusi video')
    expect(withOption({ kind: undefined })).toThrow('Jenis hasil')
    expect(() => validateStartRequest({ ...base, options: { ...base.options, outputDir: 'Z:\\tidak\\ada' } })).toThrow(
      'Folder output',
    )
  })

  test('item tidak valid ditolak', () => {
    expect(() => validateStartRequest({ ...base, items: [{ id: 'a', path: 'relatif.mp4' }] })).toThrow('absolut')
    expect(() =>
      validateStartRequest({
        ...base,
        items: [
          { id: 'a', path: 'C:\\x.mp4' },
          { id: 'a', path: 'C:\\y.mp4' },
        ],
      }),
    ).toThrow('duplikat')
  })

  test('hanya ekstensi video yang diterima sebagai input', () => {
    expect(() => validateInputFile('C:\\lagu.mp3')).toThrow(ValidationError)
    expect(() => validateInputFile('C:\\dokumen.txt')).toThrow('Bukan file video')
  })

  test('ekstensi kamera (huruf besar/kecil) dikenali sebagai video', () => {
    // Lolos cek ekstensi, lalu ditolak karena file tidak ada (bukan karena ekstensi).
    for (const ext of ['.MTS', '.m2ts', '.MOD', '.tod', '.mxf', '.dv', '.vob', '.3gp', '.wmv']) {
      expect(() => validateInputFile(`C:\\tidak-ada${ext}`)).toThrow('File tidak ditemukan')
    }
  })
})

describe('format tampilan', () => {
  test('ukuran, durasi, rentang ukuran, ringkasan', () => {
    expect(formatBytes(512)).toBe('512 B')
    expect(formatBytes(1536)).toBe('1,5 KB')
    expect(formatDuration(65)).toBe('1:05')
    expect(formatDuration(3725)).toBe('1:02:05')
    expect(formatDuration(0)).toBe('-')
    expect(formatSizeRange({ min: 1_440_000, max: 1_440_000 })).toBe('±1,4 MB')
    expect(formatEta(0.4)).toBe('<1 dtk')
    expect(formatEta(42.4)).toBe('42 dtk')
    expect(formatEta(125)).toBe('2 mnt 5 dtk')
    expect(formatEta(3780)).toBe('1 jam 3 mnt')
    expect(formatSizeRange({ min: 5_000_000, max: 8_000_000 })).toBe('4,8 MB–7,6 MB')
    expect(formatSummary({ succeeded: 3, failed: 1, cancelled: 0, lastOutputDir: null })).toBe('3 berhasil, 1 gagal')
  })

  test('info video seperti di kamera', () => {
    expect(formatVideoInfo({ ...VIDEO_1080P, fps: 25, interlaced: true })).toBe('1920×1080 25i')
    expect(formatVideoInfo({ ...VIDEO_1080P, width: 3840, height: 2160, fps: 59.94006, hdr: true })).toBe(
      '3840×2160 59,94p HDR',
    )
    expect(formatVideoInfo({ ...VIDEO_1080P, fps: 0 })).toBe('1920×1080')
    // Interlaced/progresif tidak diketahui (DV di ffprobe lama): jangan mengaku progresif.
    expect(formatVideoInfo({ ...VIDEO_1080P, fps: 25, progressive: false })).toBe('1920×1080 25 fps')
  })
})
