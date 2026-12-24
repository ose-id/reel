<script setup lang="ts">
import { useLatestRelease } from '@/composables/useLatestRelease'
import { content } from '@/content'
import ButtonLink from './ButtonLink.vue'
import WindowsLogo from './WindowsLogo.vue'

/** Tombol unduh yang selalu menuju exe rilis terbaru. */
withDefaults(defineProps<{ variant?: 'dark' | 'light'; size?: 'sm' | 'lg' }>(), { variant: 'dark', size: 'lg' })

const release = useLatestRelease()
</script>

<template>
  <ButtonLink :href="release.url" :variant="variant" :size="size">
    <WindowsLogo />
    {{ size === 'sm' ? content.nav.download : content.hero.download }}
  </ButtonLink>
</template>
