// Satu-satunya tempat frontend berbicara dengan Rust dan plugin Tauri. Komponen dan
// composable tidak boleh memanggil `invoke` langsung.
import {
  type ExpandResult,
  type JobUpdate,
  type ProbeResult,
  type QueueSummary,
  type StartQueueRequest,
  VIDEO_EXTENSIONS,
} from '@domain/types'
import { Channel, invoke } from '@tauri-apps/api/core'
import { listen } from '@tauri-apps/api/event'
import { getCurrentWebview } from '@tauri-apps/api/webview'
import { open } from '@tauri-apps/plugin-dialog'

/** File yang diseret ke jendela. Tauri langsung memberi path lengkapnya. */
export type FileDropEvent = { type: 'enter' } | { type: 'leave' } | { type: 'drop'; paths: string[] }

export const api = {
  async selectFiles(title: string, filterName: string): Promise<string[]> {
    const extensions = VIDEO_EXTENSIONS.map((extension) => extension.slice(1))
    const selected = await open({ multiple: true, title, filters: [{ name: filterName, extensions }] })
    return selected ?? []
  },

  selectOutputDir(title: string): Promise<string | null> {
    return open({ directory: true, title })
  },

  /** Folder diganti daftar video di dalamnya. */
  expandPaths(paths: string[]): Promise<ExpandResult> {
    return invoke('expand_paths', { paths })
  },

  /** File dari "Open with" atau baris perintah yang belum diambil. */
  takeOpenedPaths(): Promise<string[]> {
    return invoke('take_opened_paths')
  },

  /** Kembalikan fungsi untuk berhenti mendengarkan. */
  onPathsOpened(listener: () => void): Promise<() => void> {
    return listen('paths-opened', listener)
  },

  openResult(path: string): Promise<void> {
    return invoke('open_result', { path })
  },

  revealResult(path: string): Promise<void> {
    return invoke('reveal_result', { path })
  },

  probeFiles(paths: string[]): Promise<ProbeResult> {
    return invoke('probe_files', { paths })
  },

  /** Jalankan antrian; `onUpdate` menerima status dan progress tiap file secara berurutan. */
  startQueue(request: StartQueueRequest, onUpdate: (update: JobUpdate) => void): Promise<QueueSummary> {
    const channel = new Channel<JobUpdate>()
    channel.onmessage = onUpdate
    return invoke('start_queue', { request, onUpdate: channel })
  },

  cancel(): Promise<void> {
    return invoke('cancel_queue')
  },

  openFolder(dir: string): Promise<void> {
    return invoke('open_folder', { dir })
  },

  /** Kembalikan fungsi untuk berhenti mendengarkan. */
  onFileDrop(listener: (event: FileDropEvent) => void): Promise<() => void> {
    return getCurrentWebview().onDragDropEvent(({ payload }) => {
      if (payload.type === 'drop') listener({ type: 'drop', paths: payload.paths })
      else if (payload.type !== 'over') listener({ type: payload.type })
    })
  },
}
