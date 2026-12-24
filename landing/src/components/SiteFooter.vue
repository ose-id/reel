<script setup lang="ts">
import { OSE_URL, REPO_URL } from '@/config'
import { content } from '@/content'
</script>

<template>
  <footer class="bg-meadow py-8 text-sm text-white/70">
    <div class="mx-auto flex max-w-6xl flex-col gap-3 px-4 sm:flex-row sm:justify-between sm:px-6">
      <p>
        © 2026-present
        <a :href="OSE_URL" target="_blank" rel="noopener noreferrer" class="underline underline-offset-2">OSE</a>
        · {{ content.footer.license }}
      </p>
      <p>
        {{ content.footer.uses }}
        <a href="https://ffmpeg.org" class="underline underline-offset-2">FFmpeg</a>
        (GPLv3) ·
        <a :href="REPO_URL" target="_blank" rel="noopener noreferrer" class="underline underline-offset-2">{{
          content.footer.source
        }}</a>
      </p>
    </div>
  </footer>
</template>
