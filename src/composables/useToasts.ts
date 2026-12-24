import { ref } from 'vue'

type ToastKind = 'info' | 'success' | 'error'

interface Toast {
  id: number
  kind: ToastKind
  message: string
}

const toasts = ref<Toast[]>([])
let nextId = 1

export function useToasts() {
  function dismiss(id: number): void {
    toasts.value = toasts.value.filter((t) => t.id !== id)
  }

  function show(message: string, kind: ToastKind = 'info', timeoutMs = 5000): void {
    const id = nextId++
    toasts.value.push({ id, kind, message })
    if (toasts.value.length > 4) toasts.value.shift()
    if (timeoutMs > 0) setTimeout(() => dismiss(id), timeoutMs)
  }

  return { toasts, show, dismiss }
}
