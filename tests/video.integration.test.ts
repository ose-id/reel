import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { statSync } from 'node:fs'
import { copyFile, mkdir, mkdtemp, rm, truncate } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { getFfprobePath } from '../src/main/ffmpeg/paths'
import { activeProcessCount, runProcess } from '../src/main/ffmpeg/process'
import { probeFiles, QueueRunner } from '../src/main/queue'
import type { ConvertOptions, JobUpdate, QueueItem } from '../src/shared/types'
import { expectDecodesCleanly, ffmpeg, listFiles, sha256 } from './helpers'

/*
 * Video → MP4 dengan rekaman yang meniru file kamera sungguhan. Setiap hasil diperiksa:
 * decode penuh tanpa error (`-xerror`), codec, ukuran gambar, pixel format, audio, durasi,
 * deinterlace (filter idet), dan tidak ada `.part` atau file sumber yang berubah.
 */

let root: string
let src: string

const sample = {
  /** AVCHD camcorder: H.264 1080i50 (field bergerak sungguhan) + AC-3 5.1. */
  mts: '',
  /** iPhone: HEVC 10-bit HLG (HDR), direkam miring (rotasi 90°) + AAC. */
  iphone: '',
  /** Camcorder DV: 720×576 anamorfik 16:9, interlaced BFF, PCM. ffprobe-static tidak mengenali interlaced-nya. */
  dv: '',
  /** Camcorder JVC (MPEG-2 PS) dengan ekstensi huruf besar. */
  mod: '',
  /** Rekaman layar lama tanpa audio. */
  wmv: '',
  /** Kamera pro: MPEG-2 4:2:2 dalam MXF + PCM. */
  mxf: '',
  /** H.264 4:4:4 dengan dimensi ganjil: tidak boleh disalin & harus jadi dimensi genap. */
  odd444: '',
  /** Drone 4K. */
  drone4k: '',
  /** Video HP biasa: H.264 + AAC (bisa disalin apa adanya). */
  phone: '',
  /** H.264 ber-B-frame di AVI: disalin ke MP4 "sukses" tapi urutan frame salah, jadi harus di-encode. */
  h264Avi: '',
}

interface ProbedStream {
  codec_type: string
  codec_name: string
  codec_tag_string?: string
  width?: number
  height?: number
  pix_fmt?: string
  sample_aspect_ratio?: string
  color_transfer?: string
  channels?: number
  avg_frame_rate?: string
  side_data_list?: { rotation?: number }[]
}

async function inspect(path: string) {
  const out = await runProcess(getFfprobePath(), ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', path])
  const data = JSON.parse(out) as { format: { duration: string; format_name: string }; streams: ProbedStream[] }
  const video = data.streams.filter((s) => s.codec_type === 'video')
  const audio = data.streams.filter((s) => s.codec_type === 'audio')
  return {
    duration: Number(data.format.duration),
    formatName: data.format.format_name,
    video: video[0],
    audio: audio[0],
    streamCount: data.streams.length,
    rotation: video[0]?.side_data_list?.find((d) => d.rotation !== undefined)?.rotation ?? 0,
  }
}

/** Hitung frame interlaced vs progresif dengan filter idet ffmpeg. */
async function interlaceStats(path: string) {
  const { stderr } = await runFfmpegCapture(['-hide_banner', '-i', path, '-vf', 'idet', '-an', '-f', 'null', '-'])
  // idet mencetak ringkasan dua kali; yang terakhir berisi hitungan sebenarnya.
  const line = stderr.split('\n').findLast((l) => l.includes('Multi frame detection')) ?? ''
  const count = (label: string) => Number(new RegExp(`${label}:\\s*(\\d+)`).exec(line)?.[1] ?? Number.NaN)
  return { interlaced: count('TFF') + count('BFF'), progressive: count('Progressive') }
}

// runProcess menyembunyikan stderr saat sukses; idet menulis hasilnya di stderr.
async function runFfmpegCapture(args: string[]): Promise<{ stderr: string }> {
  const { spawn } = await import('node:child_process')
  return new Promise((resolve, reject) => {
    const child = spawn(ffmpeg, args, { windowsHide: true })
    let stderr = ''
    child.stderr.on('data', (chunk) => {
      stderr += chunk
    })
    child.on('error', reject)
    child.on('close', () => resolve({ stderr }))
  })
}

const baseOptions: ConvertOptions = {
  kind: 'video',
  format: 'mp3',
  bitrate: 192,
  videoFormat: 'h264',
  videoQuality: 'balanced',
  videoResolution: 'source',
  outputDir: null,
}

async function convert(items: QueueItem[], options: Partial<ConvertOptions>) {
  const updates: JobUpdate[] = []
  const summary = await new QueueRunner().run({ items, options: { ...baseOptions, ...options } }, (u) =>
    updates.push(u),
  )
  return { summary, updates, finals: items.map((item) => updates.findLast((u) => u.id === item.id) as JobUpdate) }
}

let outCounter = 0
/** Konversi satu file ke folder output baru; pastikan sukses, utuh, dan bisa di-decode penuh. */
async function convertOne(path: string, options: Partial<ConvertOptions>) {
  const outputDir = join(root, `hasil ${++outCounter}`)
  await mkdir(outputDir)
  const before = sha256(path)
  const { finals } = await convert([{ id: 'x', path }], { ...options, outputDir })
  const final = finals[0] as JobUpdate
  expect(final.error).toBeUndefined()
  expect(final.status).toBe('done')
  const outputPath = final.outputPath as string
  expect(outputPath.endsWith('.mp4')).toBe(true)
  expect(final.outputSize).toBe(statSync(outputPath).size)
  await expectDecodesCleanly(outputPath)
  await expectFramesInOrder(outputPath)
  expect(sha256(path)).toBe(before)
  expect(await listFiles(outputDir)).toEqual([outputPath])
  return { final, outputPath, info: await inspect(outputPath) }
}

/**
 * Waktu tampil setiap frame harus terus naik. Timestamp rusak tidak membuat decode gagal,
 * tetapi membuat gambar tersendat/urutan frame salah saat diputar.
 */
async function expectFramesInOrder(path: string) {
  const out = await runProcess(getFfprobePath(), [
    ...['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'frame=best_effort_timestamp_time'],
    ...['-of', 'csv=p=0', path],
  ])
  const times = out.trim().split(/\r?\n/).map(Number)
  expect(times.length).toBeGreaterThan(10)
  const outOfOrder = times.filter((t, i) => i > 0 && !(t > (times[i - 1] as number)))
  expect(outOfOrder).toEqual([])
}

const ff = (args: string[]) => runProcess(ffmpeg, ['-hide_banner', '-v', 'error', '-y', ...args])

beforeAll(async () => {
  root = await mkdtemp(join(tmpdir(), 'mc-video-'))
  src = join(root, 'kamera ñ 日本')
  await mkdir(src)
  for (const [key, name] of Object.entries({
    mts: '00001 acara.MTS',
    iphone: 'IMG_0001 hdr.mov',
    dv: 'tape 1998.avi',
    mod: 'MOV001.MOD',
    wmv: 'layar.wmv',
    mxf: 'A001C002.mxf',
    odd444: 'ganjil 444.mkv',
    drone4k: 'DJI_0001.mp4',
    phone: 'VID_2026.mp4',
    h264Avi: 'unduhan lama.avi',
  })) {
    sample[key as keyof typeof sample] = join(src, name)
  }

  const iphonePlain = join(root, 'iphone tanpa rotasi.mov')
  await Promise.all([
    ff([
      ...['-f', 'lavfi', '-i', 'testsrc2=s=1920x1080:r=50:d=3,tinterlace=mode=interleave_top,setfield=tff'],
      ...['-f', 'lavfi', '-i', 'sine=f=440:r=48000:d=3,aformat=channel_layouts=5.1'],
      ...['-c:v', 'libx264', '-preset', 'ultrafast', '-flags', '+ilme+ildct', '-x264-params', 'tff=1'],
      ...['-pix_fmt', 'yuv420p', '-c:a', 'ac3', '-b:a', '384k', '-f', 'mpegts', sample.mts],
    ]),
    ff([
      ...['-f', 'lavfi', '-i', 'testsrc2=s=1920x1080:r=30:d=3', '-f', 'lavfi', '-i', 'sine=d=3'],
      ...['-vf', 'format=yuv420p10le', '-c:v', 'libx265', '-preset', 'ultrafast'],
      ...['-x265-params', 'colorprim=bt2020:transfer=arib-std-b67:colormatrix=bt2020nc:log-level=error'],
      ...['-color_primaries', 'bt2020', '-color_trc', 'arib-std-b67', '-colorspace', 'bt2020nc'],
      ...['-tag:v', 'hvc1', '-c:a', 'aac', iphonePlain],
    ]),
    ff([
      ...['-f', 'lavfi', '-i', 'testsrc2=s=720x576:r=50:d=3,tinterlace=mode=interleave_bottom,setfield=bff'],
      ...['-f', 'lavfi', '-i', 'sine=r=48000:d=3'],
      ...['-c:v', 'dvvideo', '-pix_fmt', 'yuv420p', '-aspect', '16:9', '-c:a', 'pcm_s16le', sample.dv],
    ]),
    ff([
      ...['-f', 'lavfi', '-i', 'testsrc=s=720x480:r=30000/1001:d=3', '-f', 'lavfi', '-i', 'sine=r=48000:d=3'],
      ...['-c:v', 'mpeg2video', '-b:v', '6M', '-c:a', 'mp2', '-f', 'vob', sample.mod],
    ]),
    ff(['-f', 'lavfi', '-i', 'testsrc=s=640x360:r=30:d=3', '-c:v', 'wmv2', sample.wmv]),
    ff([
      ...['-f', 'lavfi', '-i', 'testsrc2=s=1920x1080:r=25:d=3', '-f', 'lavfi', '-i', 'sine=r=48000:d=3'],
      ...['-c:v', 'mpeg2video', '-pix_fmt', 'yuv422p', '-b:v', '25M', '-c:a', 'pcm_s16le', '-f', 'mxf', sample.mxf],
    ]),
    ff([
      ...['-f', 'lavfi', '-i', 'testsrc2=r=30:d=3', '-f', 'lavfi', '-i', 'sine=d=3', '-vf', 'scale=641:361,setsar=1'],
      ...['-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv444p', '-c:a', 'libopus', sample.odd444],
    ]),
    ff([
      ...['-f', 'lavfi', '-i', 'testsrc2=s=3840x2160:r=30:d=2', '-f', 'lavfi', '-i', 'sine=d=2'],
      ...['-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', '-c:a', 'aac', sample.drone4k],
    ]),
    // B-frame (-bf 3) seperti video HP sungguhan, agar urutan frame hasil salin ikut teruji.
    ff([
      ...['-f', 'lavfi', '-i', 'testsrc2=s=1280x720:r=30:d=3', '-f', 'lavfi', '-i', 'sine=d=3', '-ac', '2'],
      ...['-c:v', 'libx264', '-preset', 'veryfast', '-bf', '3', '-pix_fmt', 'yuv420p', '-c:a', 'aac', sample.phone],
    ]),
    ff([
      ...['-f', 'lavfi', '-i', 'testsrc2=s=640x360:r=30:d=3', '-f', 'lavfi', '-i', 'sine=d=3'],
      ...['-c:v', 'libx264', '-preset', 'veryfast', '-bf', '3', '-pix_fmt', 'yuv420p', '-c:a', 'mp3', sample.h264Avi],
    ]),
  ])
  // Rotasi disimpan sebagai display matrix, seperti video HP yang direkam tegak.
  await ff(['-display_rotation', '90', '-i', iphonePlain, '-c', 'copy', sample.iphone])
}, 180_000)

afterAll(async () => {
  await rm(root, { recursive: true, force: true })
})

describe('probe file kamera', () => {
  test('semua diterima dengan info video yang benar', async () => {
    const { accepted, rejected } = await probeFiles(Object.values(sample))
    expect(rejected).toEqual([])
    const byName = Object.fromEntries(accepted.map((f) => [f.path, f]))
    expect(byName[sample.mts]?.video).toMatchObject({ codec: 'h264', width: 1920, height: 1080, interlaced: true })
    expect(byName[sample.mts]?.audio).toEqual({ channels: 6, sampleRate: 48_000 })
    expect(byName[sample.iphone]?.video).toMatchObject({ codec: 'hevc', hdr: true, pixelFormat: 'yuv420p10le' })
    expect(byName[sample.dv]?.video?.sampleAspect).toBeCloseTo(64 / 45)
    expect(byName[sample.wmv]).toMatchObject({ hasAudio: false, audio: null })
    expect(byName[sample.odd444]?.video).toMatchObject({ width: 641, height: 361, pixelFormat: 'yuv444p' })
    expect(byName[sample.mod]?.video?.fps).toBeCloseTo(29.97, 2)
  }, 30_000)
})

describe('encode ke MP4 H.264', () => {
  test('MTS 1080i + AC-3 5.1: progresif, AAC stereo, durasi utuh', async () => {
    const source = await interlaceStats(sample.mts)
    expect(source.interlaced).toBeGreaterThan(source.progressive)

    const { outputPath, info } = await convertOne(sample.mts, { videoFormat: 'h264' })
    expect(info.video).toMatchObject({ codec_name: 'h264', width: 1920, height: 1080, pix_fmt: 'yuv420p' })
    expect(info.video?.avg_frame_rate).toBe('25/1')
    expect(info.audio).toMatchObject({ codec_name: 'aac', channels: 2 })
    expect(info.duration).toBeCloseTo(3, 0)
    const result = await interlaceStats(outputPath)
    expect(result.progressive).toBeGreaterThan(result.interlaced * 10)
  }, 60_000)

  test('iPhone HDR miring: jadi SDR BT.709 8-bit, tegak (portrait), 720p', async () => {
    const { info } = await convertOne(sample.iphone, { videoFormat: 'h264', videoResolution: '720' })
    expect(info.video).toMatchObject({ codec_name: 'h264', width: 720, height: 1280, pix_fmt: 'yuv420p' })
    expect(info.video?.color_transfer).toBe('bt709')
    // Rotasi sudah diterapkan ke gambar, jadi tidak boleh ada rotasi tersisa (dobel diputar).
    expect(info.rotation).toBe(0)
  }, 60_000)

  test('DV anamorfik interlaced: piksel persegi 1024×576 dan di-deinterlace walau ffprobe tidak tahu', async () => {
    const { outputPath, info } = await convertOne(sample.dv, { videoFormat: 'h264' })
    expect(info.video).toMatchObject({ width: 1024, height: 576, pix_fmt: 'yuv420p' })
    expect(['1:1', undefined]).toContain(info.video?.sample_aspect_ratio)
    const result = await interlaceStats(outputPath)
    expect(result.progressive).toBeGreaterThan(result.interlaced * 10)
  }, 60_000)

  test('MXF MPEG-2 4:2:2 dan WMV tanpa audio', async () => {
    const mxf = await convertOne(sample.mxf, { videoFormat: 'h264' })
    expect(mxf.info.video).toMatchObject({ codec_name: 'h264', pix_fmt: 'yuv420p', width: 1920, height: 1080 })
    expect(mxf.info.audio?.codec_name).toBe('aac')

    const wmv = await convertOne(sample.wmv, { videoFormat: 'h264' })
    expect(wmv.info.audio).toBeUndefined()
    expect(wmv.info.streamCount).toBe(1)
  }, 60_000)

  test('dimensi ganjil 641×361 jadi genap 640×360', async () => {
    const { info } = await convertOne(sample.odd444, { videoFormat: 'h264' })
    expect(info.video).toMatchObject({ width: 640, height: 360, pix_fmt: 'yuv420p' })
  }, 60_000)

  test('4K: batas resolusi 1080p/720p, dan "Asli" tidak mengubah ukuran', async () => {
    const full = await convertOne(sample.drone4k, { videoResolution: 'source' })
    expect(full.info.video).toMatchObject({ width: 3840, height: 2160 })
    const p1080 = await convertOne(sample.drone4k, { videoResolution: '1080' })
    expect(p1080.info.video).toMatchObject({ width: 1920, height: 1080 })
    const p720 = await convertOne(sample.drone4k, { videoResolution: '720', videoQuality: 'small' })
    expect(p720.info.video).toMatchObject({ width: 1280, height: 720 })
    // Video lebih kecil dari batas tidak diperbesar.
    const small = await convertOne(sample.mod, { videoResolution: '1080' })
    expect(small.info.video).toMatchObject({ width: 720, height: 480 })
  }, 120_000)

  test('kualitas: Kecil < Seimbang < Tinggi', async () => {
    const size = async (videoQuality: ConvertOptions['videoQuality']) =>
      (await convertOne(sample.phone, { videoQuality })).final.outputSize as number
    const [small, balanced, high] = [await size('small'), await size('balanced'), await size('high')]
    expect(small).toBeLessThan(balanced)
    expect(balanced).toBeLessThan(high)
  }, 90_000)
})

describe('encode ke MP4 H.265', () => {
  test('MOD (MPEG-2) → HEVC dengan tag hvc1, audio AAC', async () => {
    const { info } = await convertOne(sample.mod, { videoFormat: 'h265' })
    expect(info.video).toMatchObject({ codec_name: 'hevc', codec_tag_string: 'hvc1', pix_fmt: 'yuv420p' })
    expect(info.audio?.codec_name).toBe('aac')
    expect(info.duration).toBeCloseTo(3, 0)
  }, 60_000)
})

describe('salin ke MP4 (tanpa encode ulang)', () => {
  test('MTS: video disalin apa adanya (tetap interlaced), AC-3 jadi AAC stereo', async () => {
    const { final, info } = await convertOne(sample.mts, { videoFormat: 'copy' })
    expect(final.note).toBeUndefined()
    expect(info.video).toMatchObject({ codec_name: 'h264', width: 1920, height: 1080 })
    expect(info.audio).toMatchObject({ codec_name: 'aac', channels: 2 })
    expect(info.duration).toBeCloseTo(3, 0)
  }, 60_000)

  test('video HP: gambar identik bit-per-bit dengan sumber', async () => {
    const { outputPath, final } = await convertOne(sample.phone, { videoFormat: 'copy' })
    expect(final.note).toBeUndefined()
    const hashVideo = (path: string) =>
      runProcess(ffmpeg, ['-v', 'error', '-i', path, '-map', '0:v:0', '-c', 'copy', '-f', 'hash', '-'])
    expect(await hashVideo(outputPath)).toBe(await hashVideo(sample.phone))
  }, 60_000)

  test('iPhone HEVC HDR: tetap HEVC 10-bit, tag hvc1, rotasi tetap tersimpan', async () => {
    const { final, info } = await convertOne(sample.iphone, { videoFormat: 'copy' })
    expect(final.note).toBeUndefined()
    expect(info.video).toMatchObject({ codec_name: 'hevc', codec_tag_string: 'hvc1', pix_fmt: 'yuv420p10le' })
    expect(Math.abs(info.rotation)).toBe(90)
  }, 60_000)

  test('yang tidak aman disalin (DV, H.264 4:4:4, H.264 di AVI) otomatis di-encode H.264 dengan keterangan', async () => {
    for (const path of [sample.dv, sample.odd444, sample.h264Avi]) {
      const { final, info } = await convertOne(path, { videoFormat: 'copy' })
      expect(final.note).toContain('di-encode ulang ke H.264')
      expect(info.video).toMatchObject({ codec_name: 'h264', pix_fmt: 'yuv420p' })
    }
  }, 90_000)
})

describe('keamanan file', () => {
  test('MP4 ke MP4 di folder yang sama: sumber tidak ditimpa, hasil diberi (1)', async () => {
    const dir = join(root, 'folder sama')
    await mkdir(dir)
    const input = join(dir, 'liburan.mp4')
    await copyFile(sample.phone, input)
    const before = sha256(input)
    const { finals } = await convert([{ id: 'a', path: input }], { videoFormat: 'copy', outputDir: null })
    expect(finals[0]?.outputPath).toBe(join(dir, 'liburan (1).mp4'))
    expect(sha256(input)).toBe(before)
    await expectDecodesCleanly(join(dir, 'liburan (1).mp4'))
  }, 60_000)

  test('rekaman terpotong (kamera mati mendadak): hasil tetap bisa diputar sampai bagian yang ada', async () => {
    const cut = join(root, 'terpotong.mts')
    await copyFile(sample.mts, cut)
    await truncate(cut, Math.floor(statSync(cut).size * 0.6))
    const { final, info } = await convertOne(cut, { videoFormat: 'h264' })
    expect(final.status).toBe('done')
    expect(info.duration).toBeGreaterThan(1)
    expect(info.duration).toBeLessThan(3)
  }, 60_000)

  test('batal di tengah encode: tidak ada file hasil maupun .part, ffmpeg berhenti', async () => {
    const outputDir = join(root, 'batal')
    await mkdir(outputDir)
    const runner = new QueueRunner()
    const updates: JobUpdate[] = []
    const items = [
      { id: '1', path: sample.drone4k },
      { id: '2', path: sample.mts },
    ]
    const running = runner.run({ items, options: { ...baseOptions, videoFormat: 'h265', outputDir } }, (u) => {
      updates.push(u)
      if (u.status === 'processing' && u.progress > 0.05) runner.cancel()
    })
    const summary = await running
    expect(summary).toMatchObject({ succeeded: 0, cancelled: 2 })
    expect(await listFiles(outputDir)).toEqual([])
    expect(activeProcessCount()).toBe(0)
  }, 60_000)

  test('batch campuran semua file kamera ke H.264 sekaligus: semua sukses dan utuh', async () => {
    const outputDir = join(root, 'batch')
    await mkdir(outputDir)
    const items = Object.values(sample).map((path, i) => ({ id: String(i), path }))
    const { summary, finals } = await convert(items, { videoFormat: 'h264', videoResolution: '720', outputDir })
    expect(summary).toMatchObject({ succeeded: items.length, failed: 0 })
    for (const final of finals) await expectDecodesCleanly(final.outputPath as string)
    const files = await listFiles(outputDir)
    expect(files).toHaveLength(items.length)
    expect(files.filter((f) => f.endsWith('.part'))).toEqual([])
  }, 180_000)

  test('tidak ada .part tertinggal di mana pun', async () => {
    expect((await listFiles(root)).filter((path) => path.endsWith('.part'))).toEqual([])
  })
})
