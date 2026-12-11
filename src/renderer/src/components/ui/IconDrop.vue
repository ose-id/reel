<script setup lang="ts">
/** Ikon "masukkan file": panah ke bawah menuju baki. Ukuran & warna diatur lewat class dari luar. */
defineProps<{
  /** Panah turun ke baki berulang-ulang (dimatikan jika sistem minta kurangi animasi). */
  animated?: boolean
}>()
</script>

<template>
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">
    <path
      d="M12 3v11.5m0 0-4.25-4.25M12 14.5l4.25-4.25"
      stroke-linecap="round"
      stroke-linejoin="round"
      :class="{ 'motion-safe:animate-drop-in': animated }"
    />
    <path d="M3.75 14v4.25c0 .97.78 1.75 1.75 1.75h13a1.75 1.75 0 0 0 1.75-1.75V14" stroke-linecap="round" />
  </svg>
</template>
