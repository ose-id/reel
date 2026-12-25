# AGENTS.md

Panduan untuk AI agent dan kontributor. Baca ini dulu, lalu buka hanya dokumen di `.agents/` yang dibutuhkan tugasmu.

## Ringkasan

Reel (OSE): aplikasi desktop Windows (**Tauri 2**: Rust + Vue 3 + TypeScript) dengan dua mode, **video → audio** (MP3/M4A/WAV/FLAC) dan **video → video**: MP4 (H.264, H.265, atau salin tanpa encode ulang) atau MOV untuk editing (ProRes, DNxHR). Input video umum dan rekaman kamera (daftar di `shared/rules.json`). Tidak ada audio → video. FFmpeg 9.1 ditanam di dalam satu **exe portable**. UI berbahasa Inggris (default) dan Indonesia. Lisensi MIT + wajib kredit OSE (lihat `LICENSE`), pemilik OSE.

## Baca sesuai kebutuhan

| Dokumen                                            | Isi                                                                                                  |
| -------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| [.agents/architecture.md](.agents/architecture.md) | Batas proses, kepemilikan folder, kontrak IPC, alur antrian, invarian.                               |
| [.agents/ffmpeg.md](.agents/ffmpeg.md)             | Aturan FFmpeg, pipeline audio (WAV, RF64) dan video (deinterlace, HDR, salin), cara menambah format. |
| [.agents/security.md](.agents/security.md)         | Keamanan Tauri: capabilities, CSP, validasi input.                                                   |
| [.agents/conventions.md](.agents/conventions.md)   | Bahasa, format, styling Tailwind, gaya UI, komponen, kode.                                           |
| [.agents/testing.md](.agents/testing.md)           | Perintah tes, pemeriksaan wajib, sampel kamera tiruan, stress test, menguji exe.                     |
| [.agents/dependencies.md](.agents/dependencies.md) | Versi, alur perawatan dependensi, jebakan versi (TypeScript 6, Bun, ffprobe lama).                   |
| [.agents/release.md](.agents/release.md)           | Versi, build portable, merilis di GitHub, lisensi GPL, format catatan rilis.                         |
| [.agents/status.md](.agents/status.md)             | Cakupan saat ini, keterbatasan, ide lanjutan.                                                        |

## Perintah

Frontend pakai **Bun** (bukan npm/yarn/pnpm), backend pakai **Cargo**.

| Perintah                                | Fungsi                                           |
| --------------------------------------- | ------------------------------------------------ |
| `bun install`                           | Install dependensi frontend                      |
| `bun run dev`                           | Jalankan aplikasi (HMR; mengunduh FFmpeg sekali) |
| `bun run test`                          | `bun test` + `cargo test` (FFmpeg sungguhan)     |
| `bun run check` / `bun run check:fix`   | Biome, rustfmt, clippy                           |
| `bun run typecheck`                     | `vue-tsc` + `tsc`                                |
| `bun run build:win`                     | Exe portable di `release/`                       |
| `bun run landing:dev` / `landing:build` | Landing page (`landing/`)                        |
| `bun run icon`                          | Ikon dari `src/assets/icon.svg`                  |

Sebelum menyatakan tugas selesai: `bun run check`, `bun run typecheck`, `bun run test` harus lolos.

## Peta kode

```
src/                 Frontend Vue: api/ (jembatan ke Rust), domain/, composables/, components/, utils/,
                     i18n/ (kamus en/id), bindings/ (dihasilkan dari Rust, jangan diedit)
shared/              rules.json + rules.cases.json: aturan UI dan Rust; locale.ts: bahasa aplikasi dan landing
src-tauri/src/       Backend Rust: lib, commands, model, error, validate, queue, jobs, paths, rules, window
  media/             FFmpeg: process, probe, progress, audio, video, convert, tools (tanpa Tauri)
src-tauri/tests/     parity, audio, video (FFmpeg sungguhan)
tests/               Test TypeScript
landing/             Halaman unduh (Vue), workspace Bun; lihat landing/README.md
docs/                Screenshot untuk README dan landing
scripts/             prepare-ffmpeg.mjs, collect-release.mjs
.agents/             Dokumen untuk agent (lihat tabel di atas)
```

Alur data: Vue → `src/api` → command → `validate` → `queue` → `jobs` → `media/*` → FFmpeg. Progress kembali lewat `Channel<JobUpdate>`.

## Aturan wajib

- **Keamanan**: webview tidak menjalankan proses (tanpa plugin shell), capabilities minimal, CSP ketat, semua argumen command divalidasi di `validate.rs`. Detail: [security.md](.agents/security.md).
- **FFmpeg**: argumen array lewat `media::process`, tulis ke `.part`, beri nama akhir tanpa menimpa, verifikasi hasil video. Modul `media/` tidak bergantung pada Tauri. Detail: [ffmpeg.md](.agents/ffmpeg.md).
- **Hasil tidak boleh korup**: file bernama normal selalu lengkap. Fitur konversi baru wajib punya integration test yang men-decode penuh hasilnya.
- **Satu sumber**: tipe lintas batas di `model.rs` (TS dihasilkan), angka aturan di `shared/rules.json`.
- **Frontend**: pemanggilan Rust hanya lewat `src/api/`; komponen `ui/` reusable; Tailwind > `<style scoped>` > `.css`; gaya tenang, bukan "AI slop". Detail: [conventions.md](.agents/conventions.md).
- **Bahasa**: teks UI ada di kamus (`src/i18n/`, `landing/src/content/`) dengan Inggris sebagai default dan Indonesia; Rust mengirim kode `Message`, bukan kalimat (satu-satunya pengecualian: toast Windows dan dialog tutup di `notification.rs`). README berbahasa Inggris; komentar dan dokumen agent berbahasa Indonesia; nama variabel dan fungsi bahasa Inggris. Komentar menjelaskan _kenapa_.
- **Kepemilikan**: pemilik, penulis, dan hak cipta adalah **OSE**, bukan nama perorangan.
- **Versi**: rujuk dokumentasi resmi terbaru, bukan ingatan. TypeScript tetap 6.x, Tauri tetap 2.x (lihat [dependencies.md](.agents/dependencies.md)).
- **Rilis**: setiap rilis GitHub **wajib melampirkan exe portable** beserta SHA-256 dan pemberitahuan lisensi FFmpeg. Langkah: [release.md](.agents/release.md).

## Alur perubahan

1. Baca dokumen `.agents/` yang relevan dan `package.json` untuk memeriksa versi dependensi.
2. Ubah kode. Pakai pola yang sudah ada; jangan menambah file yang tidak dipakai atau ekspor yang tidak diimpor.
3. Jalankan `bun run check`, `bun run typecheck`, `bun run test`.
4. Jika menyentuh `media/`, `queue.rs`, atau `jobs.rs`, atau mengubah exe: ulangi pengujian di [testing.md](.agents/testing.md).
5. Perbarui dokumen di `.agents/` (dan `README.md` jika terlihat pengguna) bila batas arsitektur, kontrak IPC, aturan FFmpeg, versi, atau skrip build berubah.
