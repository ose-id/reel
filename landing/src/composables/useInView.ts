import { onBeforeUnmount, onMounted, ref, type ShallowRef } from 'vue'

/** `true` selama elemen terlihat di layar, supaya animasi berhenti saat tidak dilihat. */
export function useInView(element: Readonly<ShallowRef<Element | null>>) {
  const inView = ref(false)
  let observer: IntersectionObserver | undefined

  onMounted(() => {
    observer = new IntersectionObserver(([entry]) => {
      inView.value = entry?.isIntersecting ?? false
    })
    if (element.value) observer.observe(element.value)
  })
  onBeforeUnmount(() => observer?.disconnect())

  return inView
}
