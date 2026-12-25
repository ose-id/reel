import { describe, expect, test } from 'bun:test'
import {
  AUDIO_BITRATES,
  AUDIO_FORMATS,
  type AudioFormat,
  estimateOutputSize,
  TYPICAL_SPEED,
  wavTarget,
} from '@domain/audio'
import {
  estimateSeconds,
  estimateSize,
  measureRate,
  PER_FILE_OVERHEAD_SEC,
  planWork,
  sumSizeRanges,
} from '@domain/estimate'
import type { ConvertOptions, ProbedFile } from '@domain/types'
import { canCopyVideo, outputDimensions, type VideoStreamInfo } from '@domain/video'
import { locale } from '@shared/locale'
import cases from '@shared/rules.cases.json'
import rules from '@shared/rules.json'
import { t, translateMessage } from '../src/i18n'
import { formatBytes, formatDuration, formatEta, formatSizeRange, formatVideoInfo } from '../src/utils/format'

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
  wavDepth: '16',
  trackMode: 'mix',
  videoDepth: '8',
  screenFit: 'source',
  screenWidth: 1920,
  screenHeight: 1080,
  loudness: 'off',
  doubleRate: false,
  useGpu: false,
  saveReport: false,
  outputDir: null,
}

const probed = (overrides: Partial<ProbedFile> = {}): ProbedFile => ({
  path: 'C:\\v\\a.mp4',
  name: 'a.mp4',
  size: 100_000_000,
  duration: 600,
  hasAudio: true,
  audio: { channels: 2, sampleRate: 48_000 },
  audioTracks: [{ channels: 2, sampleRate: 48_000, codec: 'aac', label: null }],
  video: VIDEO_1080P,
  startTime: 0,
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

describe('format tampilan', () => {
  test('default Inggris: desimal titik dan satuan waktu', () => {
    expect(locale.value).toBe('en')
    expect(formatBytes(1536)).toBe('1.5 KB')
    expect(formatEta(125)).toBe('2 min 5 s')
    expect(t.value.result({ succeeded: 3, failed: 1, cancelled: 0, lastOutputDir: null, reportPath: null })).toBe(
      '3 succeeded, 1 failed',
    )
    expect(translateMessage({ code: 'ffmpegFailed', exit: '1', detail: '' })).toBe('FFmpeg failed (code 1).')
  })

  test('bahasa Indonesia: ukuran, durasi, rentang ukuran, ringkasan, pesan', () => {
    locale.value = 'id'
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
    expect(t.value.result({ succeeded: 3, failed: 1, cancelled: 0, lastOutputDir: null, reportPath: null })).toBe(
      '3 berhasil, 1 gagal',
    )
    expect(translateMessage({ code: 'copyFallback', codec: 'dvvideo' })).toContain('di-encode ulang ke H.264')
    locale.value = 'en'
  })

  test('info video seperti di kamera', () => {
    locale.value = 'id'
    expect(formatVideoInfo({ ...VIDEO_1080P, fps: 25, interlaced: true })).toBe('1920×1080 25i')
    expect(formatVideoInfo({ ...VIDEO_1080P, width: 3840, height: 2160, fps: 59.94006, hdr: true })).toBe(
      '3840×2160 59,94p HDR',
    )
    expect(formatVideoInfo({ ...VIDEO_1080P, fps: 0 })).toBe('1920×1080')
    // Interlaced/progresif tidak diketahui (DV di ffprobe lama): jangan mengaku progresif.
    expect(formatVideoInfo({ ...VIDEO_1080P, fps: 25, progressive: false })).toBe('1920×1080 25 fps')
    locale.value = 'en'
  })
})

// Aturan yang sama diuji di Rust (src-tauri/tests/parity.rs) terhadap file yang sama,
// agar perkiraan di UI tidak menyimpang dari konversi yang sebenarnya.
describe('paritas aturan dengan Rust', () => {
  test('wavTarget', () => {
    for (const { source, expected } of cases.wavTarget) expect(wavTarget(source)).toEqual(expected)
  })

  test('canCopyVideo', () => {
    for (const { codec, pixelFormat, path, expected } of cases.canCopyVideo) {
      expect(canCopyVideo({ ...VIDEO_1080P, codec, pixelFormat }, path)).toBe(expected)
    }
  })

  test('pilihan di UI sama dengan yang diterima Rust', () => {
    expect([...AUDIO_FORMATS]).toEqual(Object.keys(rules.audio.extensions) as AudioFormat[])
    expect([...AUDIO_BITRATES] as number[]).toEqual(rules.audio.bitrates)
  })
})
