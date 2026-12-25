import { describe, expect, test } from 'bun:test'
import { estimateSize, planWork } from '@domain/estimate'
import { DEFAULT_OPTIONS, parseOptions, settingsKey } from '@domain/options'
import { groupRecordings, toEntry } from '@domain/recording'
import type { AudioTrackInfo, ConvertOptions, ProbedFile } from '@domain/types'
import { encodeSpec, pixelInfo, type VideoStreamInfo } from '@domain/video'
import { lossWarnings } from '@domain/warnings'
import { formatAudioTrack, formatVideoSource } from '../src/utils/format'

const CAMERA: VideoStreamInfo = {
  codec: 'h264',
  width: 1920,
  height: 1080,
  sampleAspect: 1,
  fps: 25,
  interlaced: true,
  progressive: false,
  hdr: false,
  pixelFormat: 'yuv420p',
}

const mono: AudioTrackInfo = { channels: 1, sampleRate: 48_000, codec: 'pcm_s24le', label: null }

const file = (overrides: Partial<ProbedFile> = {}): ProbedFile => ({
  path: 'D:\\STREAM\\00000.MTS',
  name: '00000.MTS',
  size: 100_000_000,
  duration: 600,
  hasAudio: true,
  audio: { channels: 1, sampleRate: 48_000 },
  audioTracks: [mono],
  video: CAMERA,
  startTime: 1,
  ...overrides,
})

const part = (number: string, startTime: number, overrides: Partial<ProbedFile> = {}) =>
  file({ path: `D:\\STREAM\\${number}.MTS`, name: `${number}.MTS`, startTime, ...overrides })

const options = (overrides: Partial<ConvertOptions> = {}): ConvertOptions => ({ ...DEFAULT_OPTIONS, ...overrides })

describe('potongan rekaman kamera', () => {
  test('nomor berurutan dengan waktu bersambung digabung, urutan masuk tidak berpengaruh', () => {
    const groups = groupRecordings([part('00002', 1201), part('00000', 1), part('00001', 601)])
    expect(groups.map((group) => group.map((f) => f.name))).toEqual([['00000.MTS', '00001.MTS', '00002.MTS']])
  })

  test('rekaman terpisah, nomor meloncat, atau bentuk berbeda tidak digabung', () => {
    // Rekaman baru mulai lagi dari awal.
    expect(groupRecordings([part('00000', 1), part('00001', 1)])).toHaveLength(2)
    expect(groupRecordings([part('00000', 1), part('00002', 601)])).toHaveLength(2)
    const smaller = part('00001', 601, { video: { ...CAMERA, width: 1280, height: 720 } })
    expect(groupRecordings([part('00000', 1), smaller])).toHaveLength(2)
    const mp4 = (name: string, startTime: number) => file({ path: `D:\\${name}.mp4`, startTime })
    expect(groupRecordings([mp4('00000', 1), mp4('00001', 601)])).toHaveLength(2)
  })

  test('baris gabungan menjumlah ukuran dan durasi', () => {
    const entry = toEntry([part('00000', 1), part('00001', 601)], 'a')
    expect([entry.duration, entry.size, entry.chunks?.length]).toEqual([1200, 200_000_000, 2])
    expect(toEntry([file()], 'b').chunks).toBeUndefined()
  })
})

describe('opsi tersimpan', () => {
  test('nilai tidak dikenal diganti bawaan', () => {
    expect(parseOptions(null)).toEqual(DEFAULT_OPTIONS)
    expect(parseOptions({ videoFormat: 'prores', bitrate: 999, useGpu: 'ya', wavDepth: '24' })).toEqual(
      options({ videoFormat: 'prores', wavDepth: '24' }),
    )
  })

  test('setelan yang mengubah hasil mengubah penanda; yang tidak, tidak', () => {
    const key = (o: Partial<ConvertOptions>, tracks: number[] = []) => settingsKey(options(o), tracks)
    expect(key({ format: 'wav' })).not.toBe(key({}))
    expect(key({ format: 'wav', bitrate: 320 })).toBe(key({ format: 'wav' }))
    expect(key({ useGpu: true, saveReport: true })).toBe(key({}))
    expect(key({}, [0])).toBe(key({}))
    expect(key({}, [1])).not.toBe(key({}))
    expect(key({ kind: 'video', videoFormat: 'copy', videoQuality: 'high' })).toBe(
      key({ kind: 'video', videoFormat: 'copy' }),
    )
  })
})

describe('peringatan sebelum mulai', () => {
  const codes = (source: ProbedFile, o: Partial<ConvertOptions>, tracks: number[] = []) =>
    lossWarnings({ ...source, tracks }, options(o)).map((warning) => warning.code)

  test('trek yang tertinggal hanya diingatkan jika belum dipilih', () => {
    const four = file({ audioTracks: [mono, mono, mono, mono] })
    expect(codes(four, {})).toEqual(['tracks'])
    expect(codes(four, {}, [0])).toEqual([])
  })

  test('HDR, bit, chroma, dan audio yang menjadi AAC', () => {
    const hlg = file({ video: { ...CAMERA, hdr: true, pixelFormat: 'yuv422p10le' } })
    expect(codes(hlg, { kind: 'video' })).toEqual(['hdr', 'bitDepth', 'chroma', 'audioAac'])
    expect(codes(hlg, { kind: 'video', videoFormat: 'prores' })).toEqual(['hdr'])
    expect(codes(hlg, { kind: 'video', videoFormat: 'h265', videoDepth: '10' })).toEqual(['hdr', 'chroma', 'audioAac'])
    expect(codes(file(), { kind: 'video', videoFormat: 'copy' })).toEqual(['audioAac'])
  })

  test('WAV 16-bit dari sumber 24-bit', () => {
    expect(codes(file(), { format: 'wav' })).toEqual(['pcm16'])
    expect(codes(file(), { format: 'wav', wavDepth: '24' })).toEqual([])
  })
})

describe('perkiraan untuk fitur profesional', () => {
  test('WAV 24-bit 1,5× lebih besar; trek dipisah dijumlah', () => {
    const four = { ...file({ audioTracks: [mono, mono] }), tracks: [0, 1] }
    const size = (o: Partial<ConvertOptions>) => estimateSize(four, options({ format: 'wav', ...o })).max
    expect(size({ wavDepth: '24' })).toBe(size({}) * 1.5)
    // Digabung = 1 file stereo; dipisah = 2 file mono: datanya sama banyak, kerjanya dua kali.
    expect(size({ trackMode: 'split' })).toBe(size({}))
    expect(planWork(four, options({ trackMode: 'split' })).units).toBe(1200)
  })

  test('ProRes jauh lebih besar dari H.264; 50p dari 50i lebih besar dari 25p', () => {
    const size = (o: Partial<ConvertOptions>) => estimateSize(file(), options({ kind: 'video', ...o })).max
    expect(size({ videoFormat: 'prores' })).toBeGreaterThan(size({}) * 5)
    expect(size({ doubleRate: true })).toBeGreaterThan(size({}))
  })
})

describe('DXV dan normalisasi volume', () => {
  const screen = { kind: 'video', videoFormat: 'dxv', screenFit: 'fit', screenWidth: 1536, screenHeight: 384 } as const

  test('ukuran layar tersimpan diperiksa', () => {
    expect(parseOptions({ screenWidth: 1536, screenHeight: 384 })).toEqual(
      options({ screenWidth: 1536, screenHeight: 384 }),
    )
    for (const bad of [0, 63, 8193, 100.5, '1920']) {
      expect(parseOptions({ screenWidth: bad }).screenWidth).toBe(1920)
    }
  })

  test('penanda setelan hanya berisi yang berpengaruh', () => {
    const key = (o: Partial<ConvertOptions>) => settingsKey(options(o), [])
    expect(key({ ...screen, videoQuality: 'high', videoResolution: '720' })).toBe(key(screen))
    expect(key({ ...screen, screenWidth: 3840 })).not.toBe(key(screen))
    expect(key({ ...screen, screenFit: 'source', screenWidth: 3840 })).toBe(key({ ...screen, screenFit: 'source' }))
    expect(key({ loudness: 'online' })).not.toBe(key({}))
    expect(key({ kind: 'video', videoFormat: 'copy', loudness: 'online' })).toBe(
      key({ kind: 'video', videoFormat: 'copy' }),
    )
  })

  test('DXV jauh lebih besar dari H.264 dan mengikuti ukuran layar', () => {
    const size = (o: Partial<ConvertOptions>) => estimateSize(file(), options({ kind: 'video', ...o })).max
    expect(size({ videoFormat: 'dxv' })).toBeGreaterThan(size({}) * 5)
    expect(size(screen)).toBeLessThan(size({ videoFormat: 'dxv' }) / 2)
    expect(size({ ...screen, screenFit: 'source' })).toBe(size({ videoFormat: 'dxv' }))
  })

  test('normalisasi menambah waktu, kecuali di mode salin', () => {
    const plan = (o: Partial<ConvertOptions>) => planWork(file(), options(o))
    expect(plan({ loudness: 'online' }).units).toBeGreaterThan(plan({}).units)
    expect(plan({ loudness: 'online' }).key).not.toBe(plan({}).key)
    const copy = { kind: 'video', videoFormat: 'copy' } as const
    expect(plan({ ...copy, loudness: 'online' })).toEqual(plan(copy))
  })

  test('peringatan DXV: audio 16-bit dan transparansi', () => {
    const codes = (source: ProbedFile) =>
      lossWarnings({ ...source, tracks: [] }, options(screen)).map((warning) => warning.code)
    expect(codes(file())).toEqual(['pcm16'])
    const alpha = file({ video: { ...CAMERA, pixelFormat: 'yuva444p10le' }, audioTracks: [] })
    expect(codes(alpha)).toEqual(['bitDepth', 'alpha'])
  })
})

describe('info teknis', () => {
  test('spesifikasi hasil dan info sumber', () => {
    expect(encodeSpec('h264', 'balanced', '10', false)).toBe('libx264 · CRF 23 · 8-bit 4:2:0 · AAC 192k · .mp4')
    expect(encodeSpec('h265', 'high', '10', false)).toContain('10-bit')
    expect(encodeSpec('dnxhr', 'high', '8', false)).toBe('DNxHR HQX · 10-bit 4:2:2 · PCM 24-bit · .mov')
    expect(encodeSpec('copy', 'high', '8', false)).toBe('')
    expect(pixelInfo('yuvj420p')).toEqual({ chroma: '4:2:0', bits: 8 })
    expect(formatVideoSource(CAMERA)).toBe('H.264 1920×1080 25i · 4:2:0 8-bit')
    expect(formatAudioTrack({ channels: 6, sampleRate: 44_100, codec: 'ac3', label: null })).toBe('AC-3 5.1 44.1 kHz')
    expect(formatAudioTrack(mono)).toBe('PCM 24-bit mono 48 kHz')
  })
})
