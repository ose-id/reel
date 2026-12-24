// Siapkan FFmpeg untuk dev, test, dan build portable di src-tauri/binaries/ (tidak di-commit).
// Menaikkan versi: ubah VERSION dan SHA256, lalu jalankan semua test.
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs'
import { join, resolve } from 'node:path'
import { constants, zstdCompressSync } from 'node:zlib'

// Build "essentials" (GPLv3) dari gyan.dev, ditautkan dari https://ffmpeg.org/download.html
const VERSION = '9.1'
const SHA256 = '835b9a733445ba7a56a37a26cf7bde84e2f3ce7da2a8ec984276bb2abb1b922c'
const ARCHIVE = `ffmpeg-${VERSION}-essentials_build.7z`
const URL = `https://www.gyan.dev/ffmpeg/builds/packages/${ARCHIVE}`
// Jendela 2^27 (128 MB) membuat bagian ffprobe yang sama dengan ffmpeg hampir gratis.
// Harus sama dengan WINDOW_LOG di src-tauri/src/media/tools.rs.
const WINDOW_LOG = 27

const root = resolve(import.meta.dirname, '..')
const binaries = join(root, 'src-tauri', 'binaries')
const archivePath = join(binaries, ARCHIVE)
const manifestPath = join(binaries, 'manifest.json')
const outputs = ['ffmpeg.exe', 'ffprobe.exe', 'ffmpeg.bundle.zst', 'LICENSE'].map((name) => join(binaries, name))

const sha256 = (data) => createHash('sha256').update(data).digest('hex')
const megabytes = (bytes) => `${(bytes / 1e6).toFixed(1)} MB`

function isReady() {
  if (!existsSync(manifestPath) || !outputs.every(existsSync)) return false
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))
  return manifest.archiveSha256 === SHA256 && manifest.ffmpeg.size === statSync(outputs[0]).size
}

async function downloadArchive() {
  if (!existsSync(archivePath)) {
    console.log(`Mengunduh ${URL}`)
    const response = await fetch(URL)
    if (!response.ok) throw new Error(`Unduhan gagal: HTTP ${response.status}`)
    writeFileSync(archivePath, Buffer.from(await response.arrayBuffer()))
  }
  const actual = sha256(readFileSync(archivePath))
  if (actual !== SHA256) {
    rmSync(archivePath)
    throw new Error(`SHA-256 arsip tidak cocok (${actual}). Arsip dihapus.`)
  }
}

function extract() {
  const work = mkdtempSync(join(binaries, 'extract-'))
  try {
    // bsdtar bawaan Windows bisa membaca 7z.
    const tar = join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe')
    execFileSync(tar, ['-xf', archivePath, '-C', work])
    const top = join(work, `ffmpeg-${VERSION}-essentials_build`)
    copyFileSync(join(top, 'bin', 'ffmpeg.exe'), join(binaries, 'ffmpeg.exe'))
    copyFileSync(join(top, 'bin', 'ffprobe.exe'), join(binaries, 'ffprobe.exe'))
    copyFileSync(join(top, 'LICENSE'), join(binaries, 'LICENSE'))
  } finally {
    rmSync(work, { recursive: true, force: true })
  }
}

/** ffmpeg.exe diikuti ffprobe.exe dalam satu aliran zstd, plus manifest untuk verifikasi. */
function bundle() {
  const ffmpeg = readFileSync(join(binaries, 'ffmpeg.exe'))
  const ffprobe = readFileSync(join(binaries, 'ffprobe.exe'))
  console.log('Mengompres FFmpeg (sekali per versi)...')
  const compressed = zstdCompressSync(Buffer.concat([ffmpeg, ffprobe]), {
    params: {
      [constants.ZSTD_c_compressionLevel]: 19,
      [constants.ZSTD_c_enableLongDistanceMatching]: 1,
      [constants.ZSTD_c_windowLog]: WINDOW_LOG,
    },
  })
  writeFileSync(join(binaries, 'ffmpeg.bundle.zst'), compressed)
  const manifest = {
    version: VERSION,
    archiveSha256: SHA256,
    ffmpeg: { size: ffmpeg.length, sha256: sha256(ffmpeg) },
    ffprobe: { size: ffprobe.length, sha256: sha256(ffprobe) },
  }
  writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`)
  console.log(`FFmpeg ${VERSION}: ${megabytes(ffmpeg.length + ffprobe.length)} -> ${megabytes(compressed.length)}`)
}

mkdirSync(binaries, { recursive: true })
if (isReady()) {
  console.log(`FFmpeg ${VERSION} sudah siap.`)
} else {
  await downloadArchive()
  extract()
  bundle()
}
