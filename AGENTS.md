# AGENTS.md

Panduan untuk AI agent dan kontributor. Baca ini dulu, lalu buka hanya dokumen di `.agents/` yang dibutuhkan tugasmu.

## Ringkasan

Media Converter (OSE): aplikasi desktop Windows (Electron + Vue 3 + TypeScript) dengan dua mode, **video → audio** (MP3/M4A/WAV/FLAC) dan **video → MP4** (H.264, H.265, atau salin tanpa encode ulang). Input video umum dan rekaman kamera (daftar di `VIDEO_EXTENSIONS`, `src/shared/types.ts`). Tidak ada audio → video. Memakai FFmpeg (`ffmpeg-static`, `ffprobe-static`), dibangun dengan electron-vite, dipaketkan jadi **.exe portable** dengan electron-builder. UI berbahasa Indonesia. Lisensi MIT, pemilik OSE.

## Baca sesuai kebutuhan

| Dokumen                                            | Isi                                                                                                  |
| -------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| [.agents/architecture.md](.agents/architecture.md) | Batas proses, kepemilikan folder, kontrak IPC, alur antrian, invarian.                               |
| [.agents/ffmpeg.md](.agents/ffmpeg.md)             | Aturan FFmpeg, pipeline audio (WAV, RF64) dan video (deinterlace, HDR, salin), cara menambah format. |
| [.agents/security.md](.agents/security.md)         | Aturan keamanan Electron, validasi input, fuses.                                                     |
| [.agents/conventions.md](.agents/conventions.md)   | Bahasa, format, styling Tailwind, gaya UI, komponen, kode.                                           |
| [.agents/testing.md](.agents/testing.md)           | Perintah tes, pemeriksaan wajib, sampel kamera tiruan, stress test, menguji exe.                     |
| [.agents/dependencies.md](.agents/dependencies.md) | Versi, alur perawatan dependensi, jebakan versi (TypeScript 6, Bun, ffprobe lama).                   |
| [.agents/release.md](.agents/release.md)           | Versi, build portable, merilis di GitHub, lisensi GPL, format catatan rilis.                         |
| [.agents/status.md](.agents/status.md)             | Cakupan saat ini, keterbatasan, ide lanjutan.                                                        |

## Perintah

Selalu pakai **Bun** (bukan npm/yarn/pnpm).

| Perintah                              | Fungsi                                                             |
| ------------------------------------- | ------------------------------------------------------------------ |
| `bun install`                         | Install dependensi                                                 |
| `bun run dev`                         | Jalankan aplikasi (HMR)                                            |
| `bun run test`                        | Unit + integration test (`bun test`, menjalankan FFmpeg sungguhan) |
| `bun run check` / `bun run check:fix` | Lint + format (Biome)                                              |
| `bun run typecheck`                   | `tsc` (main/preload/test) + `vue-tsc` (renderer)                   |
| `bun run build`                       | Typecheck + build ke `out/`                                        |
| `bun run build:win`                   | Build + `.exe` portable di `release/`                              |
| `bun run icon`                        | Buat ulang `build/icon.png` dari `build/icon.svg`                  |

Sebelum menyatakan tugas selesai: `bun run check`, `bun run typecheck`, `bun run test` harus lolos.

## Peta kode

```
src/
  shared/            Tipe, format audio/video, perkiraan ukuran & waktu. Tanpa import Node/Electron/DOM.
  main/              Main process (Node): lifecycle, window, ipc, validate, queue, files.
    ffmpeg/          Modul FFmpeg murni (tanpa Electron): paths, args, videoArgs, process, probe, progress, convert.
  preload/           contextBridge → window.api (typed).
  renderer/src/      Vue 3: App.vue, components/ (ui, queue), composables/, utils/.
tests/               unit, convert.integration, video.integration, helpers.
build/               icon.svg (sumber), icon.png.
scripts/             render-icon.mjs (dijalankan dengan Electron).
.agents/             Dokumen untuk agent (lihat tabel di atas).
```

Alur data: Renderer → `window.api.*` (preload) → `ipcRenderer.invoke` → `ipc.ts` → `validate.ts` → `queue.ts` → `ffmpeg/*`. Progress kembali lewat channel `queue:job-update` → `useConverter`.

## Aturan wajib

- **Keamanan**: `contextIsolation`, `sandbox`, `nodeIntegration: false` jangan diubah. Renderer tidak boleh akses Node; fitur baru lewat `MediaConverterApi` → preload → `ipc.ts`. Setiap argumen handler IPC bertipe `unknown` dan divalidasi di `validate.ts`. Detail: [security.md](.agents/security.md).
- **FFmpeg**: selalu `spawn` dengan array argumen lewat `runProcess`. Tulis ke `.part`, beri nama akhir tanpa menimpa, verifikasi hasil video. Modul `main/ffmpeg/` tidak boleh import `electron`. Detail: [ffmpeg.md](.agents/ffmpeg.md).
- **Hasil tidak boleh korup**: file bernama normal selalu lengkap. Setiap fitur konversi baru harus punya integration test yang men-decode penuh hasilnya (`expectDecodesCleanly`).
- **Styling**: Tailwind (class di template) > `<style scoped>` > file `.css`. Gaya UI tenang, palet zinc, bukan "AI slop". Detail: [conventions.md](.agents/conventions.md).
- **Komponen**: pakai komponen `components/ui/` yang ada, reusable, data lewat props dan aksi lewat emits, state dan `window.api` di composable.
- **Bahasa**: teks UI, pesan error, dan komentar dalam Bahasa Indonesia; nama variabel dan fungsi dalam bahasa Inggris. Komentar menjelaskan _kenapa_.
- **Kepemilikan**: pemilik, penulis, dan hak cipta di berkas lisensi dan metadata adalah **OSE**, bukan nama perorangan.
- **Versi**: gunakan dokumentasi resmi terbaru, bukan ingatan. TypeScript tetap 6.x (lihat [dependencies.md](.agents/dependencies.md)).
- **Rilis**: setiap rilis GitHub **wajib melampirkan exe portable** beserta SHA-256 dan pemberitahuan lisensi FFmpeg di catatan rilis. Langkah lengkap: [release.md](.agents/release.md).

## Alur perubahan

1. Baca dokumen `.agents/` yang relevan dan `package.json` untuk memeriksa versi dependensi.
2. Ubah kode. Pakai pola yang sudah ada; jangan menambah file yang tidak dipakai atau ekspor yang tidak diimpor.
3. Jalankan `bun run check`, `bun run typecheck`, `bun run test`.
4. Jika sentuhan ke `convert.ts`, `process.ts`, atau `queue.ts`, atau mengubah exe: ulangi pengujian di [testing.md](.agents/testing.md).
5. Perbarui dokumen di `.agents/` (dan `README.md` jika terlihat pengguna) bila batas arsitektur, kontrak IPC, aturan FFmpeg, versi, atau skrip build berubah.
