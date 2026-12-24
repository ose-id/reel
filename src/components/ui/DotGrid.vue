<script setup lang="ts">
import { ref } from 'vue'

/**
 * Bidang berlatar titik-titik. Titik di sekitar kursor menebal (sorotan mengikuti mouse).
 * Isi diletakkan lewat slot dan bisa di-scroll.
 */
const root = ref<HTMLElement>()

// Posisi ditulis langsung ke CSS variable (bukan state Vue) agar tidak memicu render ulang tiap gerakan mouse.
function track(event: PointerEvent): void {
  const el = root.value
  if (!el) return
  const rect = el.getBoundingClientRect()
  el.style.setProperty('--spot-x', `${event.clientX - rect.left}px`)
  el.style.setProperty('--spot-y', `${event.clientY - rect.top}px`)
}
</script>

<template>
  <div
    ref="root"
    class="group relative flex bg-[radial-gradient(var(--color-zinc-200)_1px,transparent_1px)] bg-size-[18px_18px] dark:bg-[radial-gradient(var(--color-zinc-800)_1px,transparent_1px)]"
    @pointerenter="track"
    @pointermove="track"
  >
    <div
      class="pointer-events-none absolute inset-0 bg-[radial-gradient(var(--color-zinc-500)_1.5px,transparent_1.5px)] bg-size-[18px_18px] opacity-0 transition-opacity duration-300 [mask-image:radial-gradient(circle_160px_at_var(--spot-x,50%)_var(--spot-y,50%),black_20%,transparent)] group-hover:opacity-100 dark:bg-[radial-gradient(var(--color-zinc-400)_1.5px,transparent_1.5px)]"
      aria-hidden="true"
    />
    <div class="relative flex flex-1 overflow-y-auto">
      <slot />
    </div>
  </div>
</template>
