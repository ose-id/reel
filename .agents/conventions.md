# Konvensi kode dan UI

Baca sebelum menambah komponen, mengubah tampilan, atau menulis kode baru.

## Bahasa

- UI aplikasi dan landing: **Inggris (default)** dan **Indonesia**, dipilih lewat `shared/locale.ts` (tersimpan di `localStorage` `reel.locale`). Tidak memakai pustaka i18n: kamus bertipe `src/i18n/{en,id}.ts` dan `landing/src/content/{en,id}.ts`; TypeScript menolak kamus yang tidak lengkap.
- Teks baru selalu ditambah di kedua kamus, tidak ditulis langsung di komponen. Komponen membaca `t` (aplikasi) atau `content` (landing); daftar opsi yang berlabel dibuat `computed`.
- Rust tidak mengirim kalimat (kecuali toast dan dialog tutup di `notification.rs`): kesalahan dan keterangan berupa `Message` (kode + parameter) di `model.rs`, diterjemahkan UI. Kode baru = varian di `model.rs` + teks di kedua kamus.
- README berbahasa Inggris; komentar dan dokumen `.agents/` berbahasa Indonesia.
- Nama variabel, fungsi, dan tipe: bahasa Inggris.
- Komentar menjelaskan _kenapa_, bukan _apa_.

## Format dan lint

Rust: `rustfmt` dan `clippy -D warnings`. TypeScript, Vue, Markdown: Biome (`bun run check`, `bun run check:fix`): 2 spasi, single quote, tanpa titik koma, trailing comma, lebar 120. Biome juga memformat `.vue` (masih experimental, `html.experimentalFullSupportEnabled`) dan Markdown. Jika formatter menghasilkan bentuk aneh seperti `>Teks</Tag\n>`, tulis konten elemen di baris sendiri.

## Styling

Prioritas: **Tailwind** (class di template) > `<style scoped>` > file `.css`.

`assets/main.css` hanya untuk `@import "tailwindcss"`, `@theme`, dan base style (termasuk `cursor: pointer` global untuk tombol dan keyframe `drop-in`).

## Gaya UI

Tampilan utilitas yang tenang, bukan "AI slop".

- Palet zinc. Warna hanya untuk status: hijau selesai, merah gagal, kuning dibatalkan dan peringatan.
- Format disebut dengan nama teknisnya dulu, artinya di sebelah. Satu nama untuk satu hal.
- Uji perubahan tampilan di 760×520 sampai 3840×2081, bahasa Inggris dan Indonesia.
- Sudut tajam, angka `tabular-nums`, font Segoe UI Variable / Cascadia Mono.
- Hindari gradien, ikon dekoratif, emoji, dan kartu membulat besar.
- Wajib mendukung dark mode (`dark:` mengikuti sistem) dan lebar jendela minimum 760 px.
- Tombol memakai cursor pointer (global di `main.css`); tombol nonaktif `not-allowed`.
- Animasi hanya yang fungsional dan dibungkus `motion-safe:`.
- Aturan di bagian ini untuk aplikasi desktop. Gaya landing berbeda, lihat `landing/README.md`.
- Setiap tampilan kosong harus tetap informatif (lihat `EmptyState`: ikon, apa yang bisa diseret, format).

## Komponen

- Pakai komponen `components/ui/` yang sudah ada sebelum membuat tombol atau kontrol baru: `BaseButton`, `SegmentedControl`, `OptionSection`, `CheckOption`, `Disclosure`, `DropIcon`, `DotGrid`, `AppLogo`.
- Komponen menerima data lewat props dan mengirim aksi lewat emits. State global ada di composable; pemanggilan Rust hanya lewat `src/api/`.
- `<script setup lang="ts">`, props dan emits bertipe, `defineModel` untuk v-model.
- Satu tanggung jawab per komponen. Panel opsi dipecah: `components/options/`: `OptionsPanel` → `AudioOptions` + `AudioGuide` atau `VideoOptions` + `FormatList` + `VideoGuide`.
- Aksesibilitas: grup tombol pilihan memakai `fieldset` + `legend.sr-only`; SVG dekoratif `aria-hidden`; progress bar punya `role="progressbar"`.

## Kode

- TypeScript `strict`, `noUnusedLocals`, `noUnusedParameters`. Tidak ada `any`.
- Logika murni ditaruh di `src/domain/` (UI) atau modul Rust tanpa Tauri (`media/`, `rules.rs`, `paths.rs`) agar bisa dites sendiri.
- Angka aturan yang dipakai kedua sisi ada di `shared/rules.json`, bukan disalin.
- Rust: satu tanggung jawab per modul, komentar `//!` di atas tiap modul, error lewat `AppError`.
- Jangan ekspor sesuatu yang hanya dipakai di file itu sendiri. Ekspor hanya yang diimpor modul lain atau memang sengaja dites.
- Tidak ada `console.log` sisa.

## Dokumentasi

Perbarui dokumen di `.agents/` setiap kali batas arsitektur, kontrak IPC, aturan FFmpeg, atau skrip build berubah.
