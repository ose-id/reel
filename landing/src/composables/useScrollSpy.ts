import { onBeforeUnmount, onMounted, ref, shallowRef } from 'vue'

/** Jarak dari atas layar tempat sebuah bagian dianggap sedang dibaca. */
const READING_LINE = 160

/** Keadaan gulir halaman: sudah digulir, seberapa jauh (0..1), dan bagian yang sedang dibaca. */
export function useScrollSpy<Id extends string>(ids: readonly Id[]) {
  const scrolled = ref(false)
  const progress = ref(0)
  const active = shallowRef<Id | null>(null)

  function update() {
    const max = document.documentElement.scrollHeight - window.innerHeight
    scrolled.value = window.scrollY > 8
    progress.value = max > 0 ? Math.min(1, window.scrollY / max) : 0
    active.value =
      ids.findLast((id) => (document.getElementById(id)?.getBoundingClientRect().top ?? Infinity) <= READING_LINE) ??
      null
  }

  onMounted(() => {
    update()
    window.addEventListener('scroll', update, { passive: true })
    window.addEventListener('resize', update)
  })
  onBeforeUnmount(() => {
    window.removeEventListener('scroll', update)
    window.removeEventListener('resize', update)
  })

  return { scrolled, progress, active }
}
