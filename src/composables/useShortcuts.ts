import { onBeforeUnmount, onMounted } from 'vue'

/** Pintasan seluruh jendela: Ctrl+O tambah file, Ctrl+Enter mulai. */
export function useShortcuts(actions: { add: () => void; start: () => void }) {
  function onKeydown(event: KeyboardEvent): void {
    if (!event.ctrlKey || event.repeat) return
    const action = event.key.toLowerCase() === 'o' ? actions.add : event.key === 'Enter' ? actions.start : null
    if (!action) return
    event.preventDefault()
    action()
  }

  onMounted(() => window.addEventListener('keydown', onKeydown))
  onBeforeUnmount(() => window.removeEventListener('keydown', onKeydown))
}
