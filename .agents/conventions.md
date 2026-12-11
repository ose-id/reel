# Konvensi kode dan UI

Baca sebelum menambah komponen, mengubah tampilan, atau menulis kode baru.

## Bahasa

- Teks UI, pesan error, komentar, dan dokumen: **Bahasa Indonesia**.
- Nama variabel, fungsi, dan tipe: bahasa Inggris.
- Komentar menjelaskan _kenapa_, bukan _apa_.

## Format dan lint

Biome mengatur format dan lint (`bun run check`, `bun run check:fix`): 2 spasi, single quote, tanpa titik koma, trailing comma, lebar 120. Biome juga memformat `.vue` (masih experimental, `html.experimentalFullSupportEnabled`) dan Markdown. Jika formatter menghasilkan bentuk aneh seperti `>Teks</Tag\n>`, tulis konten elemen di baris sendiri.

## Styling

Prioritas: **Tailwind** (class di template) > `<style scoped>` > file `.css`.

`assets/main.css` hanya untuk `@import "tailwindcss"`, `@theme`, dan base style (termasuk `cursor: pointer` global untuk tombol dan keyframe `drop-in`).

## Gaya UI

Tampilan utilitas yang tenang, bukan "AI slop".

- Palet zinc. Warna hanya untuk status: hijau selesai, merah gagal, kuning dibatalkan.
- Sudut tajam, angka `tabular-nums`, font Segoe UI Variable / Cascadia Mono.
- Hindari gradien, ikon dekoratif, emoji, dan kartu membulat besar.
- Wajib mendukung dark mode (`dark:` mengikuti sistem) dan lebar jendela minimum 760 px.
- Tombol memakai cursor pointer (global di `main.css`); tombol nonaktif `not-allowed`.
- Animasi hanya yang fungsional dan dibungkus `motion-safe:`.
- Setiap tampilan kosong harus tetap informatif (lihat `EmptyState`: ikon, langkah, format).

## Komponen

- Pakai komponen `components/ui/` yang sudah ada sebelum membuat tombol atau kontrol baru: `BaseButton`, `SegmentedControl`, `OptionSection`, `IconDrop`, `DotGrid`, `AppLogo`.
- Komponen menerima data lewat props dan mengirim aksi lewat emits. State global dan pemanggilan `window.api` ada di composable.
- `<script setup lang="ts">`, props dan emits bertipe, `defineModel` untuk v-model.
- Satu tanggung jawab per komponen. Panel opsi dipecah: `OptionsPanel` → `AudioOptions` + `FormatGuide` atau `VideoOptions` + `VideoGuide`.
- Aksesibilitas: grup tombol pilihan memakai `fieldset` + `legend.sr-only`; SVG dekoratif `aria-hidden`; progress bar punya `role="progressbar"`.

## Kode

- TypeScript `strict`, `noUnusedLocals`, `noUnusedParameters`. Tidak ada `any`.
- Logika murni (rumus, parsing, pemilihan opsi) ditaruh di `src/shared/` atau modul `main/ffmpeg/` agar bisa dites tanpa Electron.
- Jangan ekspor sesuatu yang hanya dipakai di file itu sendiri. Ekspor hanya yang diimpor modul lain atau memang sengaja dites.
- Tidak ada `console.log` sisa.

## Dokumentasi

Perbarui dokumen di `.agents/` setiap kali batas arsitektur, kontrak IPC, aturan FFmpeg, atau skrip build berubah.
