import type { QueueEntry } from '@domain/types'
import type { Warning } from '@domain/warnings'
import type { RowEstimate } from '../../composables/useQueueEstimates'

/** Data turunan dan aksi per baris antrian, diteruskan dari App ke tiap baris. */
export interface RowActions {
  /** Isi kolom "Hasil". */
  estimate: (entry: QueueEntry) => RowEstimate
  /** Apa yang berkurang dari sumber dengan setelan sekarang. */
  warnings: (entry: QueueEntry) => Warning[]
  remove: (id: string) => void
  split: (id: string) => void
  setTracks: (id: string, tracks: number[]) => void
  applyTracks: (tracks: number[], trackCount: number) => void
  play: (path: string) => void
  reveal: (path: string) => void
}
