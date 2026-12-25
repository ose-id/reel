// Mengenali potongan rekaman kamera: AVCHD memecah satu rekaman panjang menjadi beberapa file
// (00000.MTS, 00001.MTS, …) yang waktunya bersambung.
import type { ProbedFile, QueueEntry } from './types'

const PART_NAME = /^(.*?)(\d+)\.(mts|m2ts)$/i
/** Selisih waktu (detik) yang masih dianggap bersambung. */
const TOLERANCE_SEC = 1

function partOf(file: ProbedFile): { key: string; number: number } | null {
  const match = PART_NAME.exec(file.path)
  if (!match) return null
  const [, prefix = '', digits = '', extension = ''] = match
  return { key: `${prefix.toLowerCase()}.${extension.toLowerCase()}`, number: Number(digits) }
}

/** `next` adalah lanjutan `previous`: nomor berurutan, bentuk sama, dan waktunya menyambung. */
function continues(previous: ProbedFile, next: ProbedFile): boolean {
  const a = partOf(previous)
  const b = partOf(next)
  if (!a || !b || a.key !== b.key || b.number !== a.number + 1) return false
  if (previous.video?.width !== next.video?.width || previous.video?.height !== next.video?.height) return false
  if (previous.audioTracks.length !== next.audioTracks.length) return false
  return Math.abs(next.startTime - previous.startTime - previous.duration) <= TOLERANCE_SEC
}

/** Kelompokkan potongan yang bersambung; file lain menjadi kelompok berisi satu. */
export function groupRecordings(files: readonly ProbedFile[]): ProbedFile[][] {
  const sorted = [...files].sort((a, b) => a.path.localeCompare(b.path))
  const groups: ProbedFile[][] = []
  for (const file of sorted) {
    const group = groups.at(-1)
    const previous = group?.at(-1)
    if (group && previous && continues(previous, file)) group.push(file)
    else groups.push([file])
  }
  return groups
}

/** Satu baris antrian dari satu file, atau dari potongan-potongan satu rekaman. */
export function toEntry(files: readonly [ProbedFile, ...ProbedFile[]], id: string): QueueEntry {
  const [first] = files
  const entry: QueueEntry = { ...first, id, status: 'waiting', progress: 0, tracks: [] }
  if (files.length === 1) return entry
  return {
    ...entry,
    size: files.reduce((total, file) => total + file.size, 0),
    duration: files.reduce((total, file) => total + file.duration, 0),
    chunks: [...files],
  }
}
