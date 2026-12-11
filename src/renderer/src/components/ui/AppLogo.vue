<script setup lang="ts">
// Satu sumber dengan ikon .exe (build/icon.svg), supaya logo di aplikasi selalu sama.
import logoUrl from '../../../../../build/icon.svg'
</script>

<template>
  <img :src="logoUrl" alt="" draggable="false">
</template>
