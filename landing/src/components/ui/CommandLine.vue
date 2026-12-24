<script setup lang="ts">
import { onBeforeUnmount, ref } from 'vue'
import { content } from '@/content'

/** Satu baris perintah dengan tombol salin. */
const props = defineProps<{ label: string; command: string }>()

const copied = ref(false)
let timer: ReturnType<typeof setTimeout> | undefined

async function copy() {
  await navigator.clipboard.writeText(props.command)
  copied.value = true
  clearTimeout(timer)
  timer = setTimeout(() => {
    copied.value = false
  }, 2000)
}
onBeforeUnmount(() => clearTimeout(timer))
</script>

<template>
  <figure>
    <figcaption class="mb-1 text-xs text-zinc-500">{{ label }}</figcaption>
    <div class="flex items-stretch bg-ink text-white">
      <code class="min-w-0 flex-1 overflow-x-auto px-3 py-2.5 font-mono text-xs whitespace-nowrap">{{ command }}</code>
      <button
        type="button"
        class="cursor-pointer border-l border-white/20 px-3 text-xs hover:bg-white/10"
        @click="copy"
      >
        <span aria-live="polite">{{ copied ? content.faq.copied : content.faq.copy }}</span>
      </button>
    </div>
  </figure>
</template>
