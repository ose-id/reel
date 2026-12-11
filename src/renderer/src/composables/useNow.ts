import { onBeforeUnmount, type Ref, ref, watch } from 'vue'

/** Waktu sekarang (ms) yang diperbarui berkala, hanya selama `active` bernilai true. */
export function useNow(active: Ref<boolean>, intervalMs = 500): Ref<number> {
  const now = ref(Date.now())
  let timer: ReturnType<typeof setInterval> | undefined

  watch(
    active,
    (isActive) => {
      clearInterval(timer)
      now.value = Date.now()
      if (isActive) timer = setInterval(() => (now.value = Date.now()), intervalMs)
    },
    { immediate: true },
  )
  onBeforeUnmount(() => clearInterval(timer))

  return now
}
