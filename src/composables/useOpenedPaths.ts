import { onBeforeUnmount, onMounted } from 'vue'
import { api } from '../api'

/** File dari "Open with" atau yang diseret ke exe, saat aplikasi dibuka maupun sudah terbuka. */
export function useOpenedPaths(take: () => void) {
  let stop: (() => void) | undefined
  let disposed = false

  onMounted(async () => {
    const unlisten = await api.onPathsOpened(take)
    if (disposed) return unlisten()
    stop = unlisten
    // Setelah mulai mendengarkan, supaya tidak ada yang terlewat di antaranya.
    take()
  })
  onBeforeUnmount(() => {
    disposed = true
    stop?.()
  })
}
