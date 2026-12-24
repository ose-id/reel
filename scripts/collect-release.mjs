// Salin hasil build portable ke release/ dengan nama berversi, lalu cetak ukuran dan SHA-256
// untuk catatan rilis.
import { createHash } from 'node:crypto'
import { copyFileSync, mkdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

const root = resolve(import.meta.dirname, '..')
const { version } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
const target = join(root, 'release', `Reel-${version}-portable.exe`)

mkdirSync(join(root, 'release'), { recursive: true })
copyFileSync(join(root, 'src-tauri', 'target', 'release', 'reel.exe'), target)

const data = readFileSync(target)
console.log(
  `${target}\n${(data.length / 1e6).toFixed(1)} MB\nSHA-256 ${createHash('sha256').update(data).digest('hex')}`,
)
