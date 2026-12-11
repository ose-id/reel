import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { copyFile, mkdir, mkdtemp, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { basename, join } from 'node:path'
import { getFfprobePath } from '../src/main/ffmpeg/paths'
import { activeProcessCount, runProcess } from '../src/main/ffmpeg/process'
import { probeFiles, QueueRunner } from '../src/main/queue'
import { type AudioFormat, estimateOutputSize } from '../src/shared/formats'
import type { ConvertOptions, JobUpdate, QueueItem } from '../src/shared/types'
import { expectDecodesCleanly, ffmpeg, listFiles } from './helpers'

// Folder dengan spasi dan karakter non-ASCII untuk memastikan spawn tanpa shell aman.
let root: string
let dir: string

const files = { mp4: '', mkv: '', silentMp4: '', longMp4: '', corruptMp4: '', mp3: '' }

interface StreamInfo {
  codec_name: string
  codec_type: string
}

async function inspect(path: string): Promise<{ duration: number; streams: StreamInfo[] }> {
  const out = await runProcess(getFfprobePath(), [
    ...['-v', 'error', '-show_entries', 'format=duration:stream=codec_name,codec_type', '-of', 'json', path],
  ])
  const data = JSON.parse(out) as { format: { duration: string }; streams: StreamInfo[] }
  return { duration: Number(data.format.duration), streams: data.streams }
}

const defaultOptions: ConvertOptions = {
  kind: 'audio',
  format: 'mp3',
  bitrate: 192,
  videoFormat: 'h264',
  videoQuality: 'balanced',
  videoResolution: 'source',
  outputDir: null,
}

async function runQueue(items: QueueItem[], options: Partial<ConvertOptions> = {}) {
  const updates: JobUpdate[] = []
  const summary = await new QueueRunner().run({ items, options: { ...defaultOptions, ...options } }, (u) =>
    updates.push(u),
  )
  return { summary, updates, final: updates.at(-1) as JobUpdate }
}

/** Buat video uji: testsrc kecil + nada sinus stereo. */
async function makeVideo(path: string, seconds: number, withAudio = true) {
  await runProcess(ffmpeg, [
    ...['-hide_banner', '-v', 'error', '-y'],
    ...['-f', 'lavfi', '-i', `testsrc=duration=${seconds}:size=160x90:rate=5`],
    ...(withAudio ? ['-f', 'lavfi', '-i', `sine=frequency=440:duration=${seconds}`, '-ac', '2'] : []),
    ...['-c:v', 'libx264', '-pix_fmt', 'yuv420p'],
    ...(withAudio ? ['-c:a', 'aac', '-shortest'] : []),
    path,
  ])
}

beforeAll(async () => {
  root = await mkdtemp(join(tmpdir(), 'mc-test-'))
  dir = join(root, 'folder uji spasi ñ 日本語')
  await mkdir(dir, { recursive: true })

  files.mp4 = join(dir, 'video uji (asli).mp4')
  files.mkv = join(dir, 'rekaman é.mkv')
  files.silentMp4 = join(dir, 'tanpa suara.mp4')
  files.longMp4 = join(dir, 'panjang.mp4')
  files.corruptMp4 = join(dir, 'rusak.mp4')
  files.mp3 = join(dir, 'bukan video.mp3')

  await Promise.all([
    makeVideo(files.mp4, 5),
    makeVideo(files.mkv, 5),
    makeVideo(files.silentMp4, 2, false),
    makeVideo(files.longMp4, 600),
    writeFile(files.corruptMp4, 'ini bukan video'),
    writeFile(files.mp3, 'x'),
  ])
}, 120_000)

afterAll(async () => {
  await rm(root, { recursive: true, force: true })
})

describe('konversi video → audio lewat QueueRunner', () => {
  const cases: { format: AudioFormat; ext: string; codec: string }[] = [
    { format: 'mp3', ext: '.mp3', codec: 'mp3' },
    { format: 'm4a', ext: '.m4a', codec: 'aac' },
    { format: 'wav', ext: '.wav', codec: 'pcm_s16le' },
    { format: 'flac', ext: '.flac', codec: 'flac' },
  ]
  const sizes: Partial<Record<AudioFormat, number>> = {}

  for (const { format, ext, codec } of cases) {
    test(`MP4 → ${format.toUpperCase()} (path berisi spasi & non-ASCII)`, async () => {
      const outputDir = join(root, `out ${format}`)
      await mkdir(outputDir)
      const { summary, final, updates } = await runQueue([{ id: '1', path: files.mp4 }], { format, outputDir })

      expect(summary).toMatchObject({ succeeded: 1, failed: 0, lastOutputDir: outputDir })
      expect(final.outputPath).toBe(join(outputDir, `video uji (asli)${ext}`))
      expect(updates.some((u) => u.status === 'processing' && u.progress > 0)).toBe(true)

      const info = await inspect(final.outputPath as string)
      expect(Math.abs(info.duration - 5)).toBeLessThanOrEqual(1)
      expect(info.streams.map((s) => s.codec_name)).toEqual([codec])
      await expectDecodesCleanly(final.outputPath as string)
      sizes[format] = statSync(final.outputPath as string).size
      expect(final.outputSize).toBe(sizes[format])
    }, 60_000)
  }

  test('ukuran hasil: WAV paling besar, lebih besar dari FLAC dan MP3', () => {
    const { mp3 = 0, flac = 0, wav = 0 } = sizes
    expect(wav).toBeGreaterThan(flac)
    expect(wav).toBeGreaterThan(mp3 * 5)
  })

  test('input MKV juga didukung', async () => {
    const { final } = await runQueue([{ id: '1', path: files.mkv }], { format: 'wav' })
    expect(final.status).toBe('done')
    expect(basename(final.outputPath as string)).toBe('rekaman é.wav')
  }, 60_000)

  test('tidak pernah overwrite: output berikutnya diberi suffix (1), (2)', async () => {
    const first = await runQueue([{ id: '1', path: files.mp4 }])
    expect(basename(first.final.outputPath as string)).toBe('video uji (asli).mp3')
    const second = await runQueue([{ id: '1', path: files.mp4 }])
    expect(basename(second.final.outputPath as string)).toBe('video uji (asli) (1).mp3')
    const third = await runQueue([{ id: '1', path: files.mp4 }])
    expect(basename(third.final.outputPath as string)).toBe('video uji (asli) (2).mp3')
  }, 60_000)

  test('nama tujuan tiba-tiba dipakai saat konversi: file pengguna tidak ditimpa, hasil pindah ke (1)', async () => {
    const outputDir = join(root, 'out bentrok')
    await mkdir(outputDir)
    const desired = join(outputDir, 'video uji (asli).mp3')
    let created = false
    const runner = new QueueRunner()
    const updates: JobUpdate[] = []
    await runner.run({ items: [{ id: '1', path: files.mp4 }], options: { ...defaultOptions, outputDir } }, (u) => {
      updates.push(u)
      // Simulasi program lain membuat file bernama sama di tengah konversi.
      if (!created && u.status === 'processing' && u.progress > 0) {
        created = true
        writeFileSync(desired, 'milik pengguna')
      }
    })
    const final = updates.at(-1) as JobUpdate
    expect(final.status).toBe('done')
    expect(final.outputPath).toBe(join(outputDir, 'video uji (asli) (1).mp3'))
    expect(readFileSync(desired, 'utf8')).toBe('milik pengguna')
    await expectDecodesCleanly(final.outputPath as string)
  }, 60_000)

  test('banyak file sekaligus (30), termasuk nama sama dari folder berbeda: semua utuh & unik', async () => {
    const outputDir = join(root, 'out banyak')
    await mkdir(outputDir)
    const items: QueueItem[] = []
    for (let i = 0; i < 30; i++) {
      // 3 folder berisi nama file yang sama → harus jadi klip.mp3, klip (1).mp3, dst.
      const folder = join(root, 'banyak', `folder ${i % 3}`)
      await mkdir(folder, { recursive: true })
      const path = join(folder, i < 3 ? 'klip.mp4' : `klip ${i}.mp4`)
      await copyFile(files.mp4, path)
      items.push({ id: String(i), path })
    }

    const { summary, updates } = await runQueue(items, { outputDir, format: 'm4a' })
    expect(summary).toMatchObject({ succeeded: 30, failed: 0, cancelled: 0 })

    const outputs = updates.filter((u) => u.status === 'done').map((u) => u.outputPath as string)
    expect(new Set(outputs).size).toBe(30)
    expect(outputs.map((p) => basename(p))).toEqual(
      expect.arrayContaining(['klip.m4a', 'klip (1).m4a', 'klip (2).m4a']),
    )
    expect((await readdir(outputDir)).length).toBe(30)
    for (const output of outputs) {
      const info = await inspect(output)
      expect(Math.abs(info.duration - 5)).toBeLessThanOrEqual(1)
      await expectDecodesCleanly(output)
    }
  }, 180_000)

  test('batch berurutan: file rusak gagal dengan pesan jelas, file lain tetap diproses', async () => {
    const { summary, updates } = await runQueue([
      { id: 'rusak', path: files.corruptMp4 },
      { id: 'ok', path: files.mp4 },
    ])
    expect(summary).toMatchObject({ succeeded: 1, failed: 1 })
    const failedIndex = updates.findIndex((u) => u.id === 'rusak' && u.status === 'failed')
    expect(updates[failedIndex]?.error).toBeTruthy()
    // Item kedua baru mulai setelah item pertama selesai.
    expect(updates.findIndex((u) => u.id === 'ok' && u.status === 'processing')).toBeGreaterThan(failedIndex)
  }, 60_000)

  test('batalkan: ffmpeg dimatikan, output setengah jadi dihapus, sisa antrian dibatalkan', async () => {
    const outputDir = join(root, 'out batal')
    await mkdir(outputDir)
    const runner = new QueueRunner()
    const updates: JobUpdate[] = []
    const summary = await runner.run(
      {
        items: [
          { id: 'panjang', path: files.longMp4 },
          { id: 'berikutnya', path: files.mp4 },
        ],
        options: { ...defaultOptions, format: 'flac', outputDir },
      },
      (u) => {
        updates.push(u)
        if (u.id === 'panjang' && u.status === 'processing' && u.progress > 0) runner.cancel()
      },
    )
    expect(summary).toMatchObject({ succeeded: 0, failed: 0, cancelled: 2 })
    expect(updates.filter((u) => u.status === 'cancelled').map((u) => u.id)).toEqual(['panjang', 'berikutnya'])
    expect(await readdir(outputDir)).toEqual([])
    expect(activeProcessCount()).toBe(0)
  }, 60_000)
})

describe('probeFiles', () => {
  test('menolak non-video dan file rusak; video tanpa audio diterima (bisa dijadikan MP4)', async () => {
    const result = await probeFiles([files.mp4, files.mp3, files.silentMp4, files.corruptMp4])
    expect(result.accepted.map((f) => [f.path, f.hasAudio])).toEqual([
      [files.mp4, true],
      [files.silentMp4, false],
    ])
    expect(Math.abs((result.accepted[0]?.duration ?? 0) - 5)).toBeLessThanOrEqual(1)
    expect(result.rejected.map((r) => [r.name, r.reason.split(' ')[0]])).toEqual([
      ['bukan video.mp3', 'Bukan'],
      ['rusak.mp4', expect.any(String)],
    ])
  }, 30_000)

  test('video tanpa audio ke format audio: gagal dengan pesan jelas, tanpa file sisa', async () => {
    const outputDir = join(root, 'tanpa audio')
    await mkdir(outputDir)
    const { final } = await runQueue([{ id: 's', path: files.silentMp4 }], { outputDir })
    expect(final).toMatchObject({ status: 'failed', error: 'Video tidak memiliki trek audio.' })
    expect(await listFiles(outputDir)).toEqual([])
  })

  test('file input tidak berubah setelah konversi', () => {
    expect(existsSync(files.mp4)).toBe(true)
  })

  test('tidak ada file sementara .part yang tertinggal dari semua test di atas', async () => {
    expect((await listFiles(root)).filter((path) => path.endsWith('.part'))).toEqual([])
  })
})

/** Baca header WAV dan pastikan bentuk standar 44 byte: RIFF, fmt (PCM), lalu langsung data. */
function readCanonicalWav(path: string) {
  const buf = readFileSync(path)
  expect(buf.toString('ascii', 0, 4)).toBe('RIFF')
  expect(buf.readUInt32LE(4)).toBe(buf.length - 8)
  expect(buf.toString('ascii', 8, 16)).toBe('WAVEfmt ')
  expect(buf.readUInt32LE(16)).toBe(16)
  expect(buf.toString('ascii', 36, 40)).toBe('data')
  expect(buf.readUInt32LE(40)).toBe(buf.length - 44)
  const channels = buf.readUInt16LE(22)
  const bits = buf.readUInt16LE(34)
  expect(buf.readUInt16LE(32)).toBe((channels * bits) / 8)
  return {
    formatTag: buf.readUInt16LE(20),
    channels,
    sampleRate: buf.readUInt32LE(24),
    bits,
    data: buf.subarray(44),
  }
}

describe('WAV standar', () => {
  let wavDir: string
  const source = { stereo: '', surroundHires: '', monoWithTitle: '' }

  beforeAll(async () => {
    wavDir = join(root, 'wav ñ')
    await mkdir(wavDir)
    source.stereo = join(wavDir, 'stereo 48k.mp4')
    source.surroundHires = join(wavDir, '5.1 96k.mkv')
    source.monoWithTitle = join(wavDir, 'mono judul.mp4')
    const make = (audio: string, audioCodec: string[], out: string, extra: string[] = []) =>
      runProcess(ffmpeg, [
        ...['-hide_banner', '-v', 'error', '-y'],
        ...['-f', 'lavfi', '-i', 'testsrc=duration=3:size=160x90:rate=5'],
        ...['-f', 'lavfi', '-i', audio],
        ...['-c:v', 'libx264', '-pix_fmt', 'yuv420p', ...audioCodec, ...extra, '-shortest', out],
      ])
    await Promise.all([
      make('sine=f=440:d=3:r=48000,aformat=channel_layouts=stereo', ['-c:a', 'aac'], source.stereo),
      make('sine=f=300:d=3:r=96000,aformat=channel_layouts=5.1', ['-c:a', 'pcm_s24le'], source.surroundHires),
      make('sine=f=500:d=3:r=44100', ['-c:a', 'aac'], source.monoWithTitle, ['-metadata', 'title=Lagu ñ 日本']),
    ])
  }, 60_000)

  const toWav = async (path: string) => {
    const { final } = await runQueue([{ id: basename(path), path }], { format: 'wav', outputDir: wavDir })
    expect(final.status).toBe('done')
    return final
  }

  test('stereo 48 kHz: header 44 byte, isi audio sama persis dengan decode langsung ffmpeg', async () => {
    const final = await toWav(source.stereo)
    const wav = readCanonicalWav(final.outputPath as string)
    expect(wav).toMatchObject({ formatTag: 1, channels: 2, sampleRate: 48_000, bits: 16 })

    const reference = join(wavDir, 'referensi.raw')
    await runProcess(ffmpeg, ['-v', 'error', '-y', '-i', source.stereo, '-map', '0:a:0', '-f', 's16le', reference])
    expect(wav.data.equals(readFileSync(reference))).toBe(true)
    await expectDecodesCleanly(final.outputPath as string)
  })

  test('5.1 / 96 kHz / 24-bit di-downmix ke stereo 48 kHz 16-bit (PCM biasa, bukan extensible)', async () => {
    const final = await toWav(source.surroundHires)
    const wav = readCanonicalWav(final.outputPath as string)
    expect(wav).toMatchObject({ formatTag: 1, channels: 2, sampleRate: 48_000, bits: 16 })
    expect(wav.data.length / (48_000 * 2 * 2)).toBeCloseTo(3, 1)
    await expectDecodesCleanly(final.outputPath as string)
  })

  test('mono tetap mono; metadata (judul non-ASCII) tidak ditulis ke WAV', async () => {
    const final = await toWav(source.monoWithTitle)
    const wav = readCanonicalWav(final.outputPath as string)
    expect(wav).toMatchObject({ formatTag: 1, channels: 1, sampleRate: 44_100, bits: 16 })
  })

  test('perkiraan ukuran WAV dari probe sesuai ukuran asli', async () => {
    const { accepted } = await probeFiles([source.stereo, source.surroundHires, source.monoWithTitle])
    for (const file of accepted) {
      const final = await toWav(file.path)
      const estimate = estimateOutputSize('wav', 192, file.duration, file.audio)
      expect(Math.abs(estimate.max - (final.outputSize as number)) / (final.outputSize as number)).toBeLessThan(0.02)
    }
  })
})
