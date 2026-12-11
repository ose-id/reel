<script setup lang="ts">
import IconDrop from './ui/IconDrop.vue'

/** Lapisan penuh jendela yang muncul saat file sedang di-drag ke aplikasi. */
defineProps<{ acceptedLabel: string; blocked: boolean }>()
</script>

<template>
  <div class="pointer-events-none fixed inset-0 z-40 flex bg-white/90 p-4 dark:bg-zinc-950/90">
    <div
      class="flex flex-1 flex-col items-center justify-center border-2 border-dashed border-zinc-900 text-center dark:border-zinc-100"
    >
      <IconDrop class="size-12" :class="{ 'text-zinc-400': blocked }" :animated="!blocked" />
      <p class="mt-4 text-xl font-semibold">
        {{ blocked ? 'Tunggu konversi selesai' : 'Lepaskan untuk menambah ke antrian' }}
      </p>
      <p class="mt-1 text-zinc-600 dark:text-zinc-400">Video yang diterima: {{ acceptedLabel }}</p>
    </div>
  </div>
</template>
