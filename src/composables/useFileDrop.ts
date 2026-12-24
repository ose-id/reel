import { onBeforeUnmount, onMounted, ref } from 'vue'
import { api } from '../api'

/** Drag & drop file ke seluruh jendela. Memanggil `onDrop` dengan path absolut tiap file. */
export function useFileDrop(onDrop: (paths: string[]) => void) {
  const dragging = ref(false)
  let stop: (() => void) | undefined
  let disposed = false

  onMounted(async () => {
    const unlisten = await api.onFileDrop((event) => {
      dragging.value = event.type === 'enter'
      if (event.type === 'drop' && event.paths.length > 0) onDrop(event.paths)
    })
    // Komponen bisa sudah dilepas saat pendaftaran selesai.
    if (disposed) unlisten()
    else stop = unlisten
  })
  onBeforeUnmount(() => {
    disposed = true
    stop?.()
  })

  return { dragging }
}
