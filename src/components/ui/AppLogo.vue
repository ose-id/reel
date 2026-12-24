<script setup lang="ts">
// Satu sumber dengan ikon .exe (`bun run icon`), supaya logo di aplikasi selalu sama.
import logoUrl from '../../assets/icon.svg'
</script>

<template>
  <img :src="logoUrl" alt="" draggable="false">
</template>
