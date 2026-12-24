# Arsitektur

Batas lapisan, kepemilikan file, alur data, dan invarian. Baca sebelum mengubah struktur, command Tauri, atau alur antrian.

## Monorepo

Root adalah aplikasi Tauri (tata letak resmi Tauri) sekaligus root workspace Bun; satu-satunya workspace lain adalah `landing/`. Versi paket yang dipakai keduanya ditulis di `workspaces.catalog` pada `package.json` root dan dirujuk dengan `catalog:`. Logo (`src/assets/icon.svg`) dan screenshot (`docs/tour/`) satu sumber untuk aplikasi, README, dan landing. Jangan menambah workspace tanpa kebutuhan nyata.

## Lapisan

```
Vue 3 (WebView2, tanpa akses file/proses)
  │  src/api/index.ts   ← satu-satunya pemanggil invoke/Channel/plugin
Tauri commands (src-tauri/src/commands.rs, tipis)
  │  validate → queue → jobs → media/*
FFmpeg 9.1 (ffmpeg.exe, ffprobe.exe; argumen array, tanpa shell)
```

## Kepemilikan file

| Path                                                | Isi                                                                                                        |
| --------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| `src/api/`                                          | Jembatan ke Rust. Komponen/composable tidak memanggil `invoke` langsung.                                   |
| `src/bindings/`                                     | Tipe TS **dihasilkan** dari `model.rs` oleh `cargo test`. Jangan diedit.                                   |
| `src/domain/`                                       | Aturan dan perkiraan untuk UI (murni, dites dengan `bun test`).                                            |
| `src/i18n/`                                         | Kamus Inggris dan Indonesia, termasuk teks tiap `Message`.                                                 |
| `shared/locale.ts`                                  | Bahasa aktif, dipakai aplikasi dan landing.                                                                |
| `src/composables/`, `src/components/`, `src/utils/` | State, tampilan (`components/options/`, `queue/`, `ui/`), format teks.                                                                              |
| `shared/rules.json`                                 | Angka aturan yang dipakai UI **dan** Rust.                                                                 |
| `shared/rules.cases.json`                           | Kasus uji aturan yang dijalankan di kedua sisi.                                                            |
| `src-tauri/src/lib.rs`                              | Merakit plugin, state, command, dan penutupan aplikasi.                                                    |
| `src-tauri/src/model.rs`                            | Tipe lintas batas (serde + ts-rs).                                                                         |
| `src-tauri/src/error.rs`                            | `AppError`; dikirim ke UI sebagai `Message` (kode + parameter).                                            |
| `src-tauri/src/validate.rs`                         | Pemeriksaan semua data dari webview.                                                                       |
| `src-tauri/src/queue.rs`                            | `probe_files` dan `QueueRunner` (satu file sekaligus, batal, progress).                                    |
| `src-tauri/src/jobs.rs`                             | Konversi satu item: audio/video dan fallback salin → encode.                                               |
| `src-tauri/src/paths.rs`                            | Nama output unik.                                                                                          |
| `src-tauri/src/child_guard.rs`                      | Job Object Windows: FFmpeg ikut mati bersama aplikasi.                                                     |
| `src-tauri/src/notification.rs`                     | Teks toast Windows (satu-satunya kalimat dari Rust).                                                       |
| `src-tauri/src/media/`                              | FFmpeg: `process`, `probe`, `progress`, `audio`, `video`, `convert`, `tools`. Tidak bergantung pada Tauri. |
| `src-tauri/src/window.rs`                           | Jendela utama dan ukuran awal.                                                                             |
| `src-tauri/capabilities/`                           | Izin webview.                                                                                              |
| `landing/`                                          | Halaman unduh statis. Dari aplikasi memakai `shared/`, rumus ukuran `src/domain/`, logo, dan screenshot.   |
| `scripts/`                                          | `prepare-ffmpeg.mjs` (FFmpeg), `collect-release.mjs` (exe rilis).                                          |

## Command

| Command        | `api.*`                         | Catatan                                                                             |
| -------------- | ------------------------------- | ----------------------------------------------------------------------------------- |
| `probe_files`  | `probeFiles(paths)`             | `accepted` (info ffprobe) dan `rejected` (alasan).                                  |
| `start_queue`  | `startQueue(request, onUpdate)` | Progress lewat `Channel<JobUpdate>`; mengembalikan `QueueSummary`, lalu notifikasi. |
| `cancel_queue` | `cancel()`                      | Menghentikan proses berjalan dan sisa antrian.                                      |
| `open_folder`  | `openFolder(dir)`               | Folder divalidasi, dibuka lewat plugin opener dari Rust.                            |

Dialog file (`@tauri-apps/plugin-dialog`) dan drag & drop (`onDragDropEvent`) dipanggil dari `src/api/`.

Menambah fitur: tipe di `model.rs` → command di `commands.rs` (daftarkan di `lib.rs`) → validasi di `validate.rs` → method di `src/api/` → `cargo test` untuk memperbarui `src/bindings/`.

## Alur antrian

1. Tambah file: `useConverter` memanggil `probeFiles` per kelompok 100 (diserialkan lewat `addChain`).
   `probe_files` menjalankan beberapa ffprobe sekaligus (maks. 8), urutan hasil tetap.
2. Mulai: `start_queue` memvalidasi, lalu `QueueRunner` memproses satu file sekaligus.
3. Per file: validasi path → ffprobe ulang (data dari webview tidak dipercaya) → `Job` audio/video.
4. `media::convert::run`: ffmpeg menulis `<output>.part` → verifikasi (video) → `persist_noclobber` ke nama akhir.
5. Progress: `-progress pipe:1` (`out_time_us`) → dibatasi 100 ms → `Channel`.

## Perkiraan ukuran & waktu

`src/domain/estimate.ts` (`planWork`, `estimateSize`, `estimateSeconds`, `remainingSeconds`, `recordRate`). Audio memakai `TYPICAL_SPEED`, video `TYPICAL_VIDEO_RATE`; saat antrian berjalan diganti kecepatan terukur per `WorkPlan.key`.

## Siklus hidup

- Satu instance (plugin single-instance, didaftarkan pertama).
- FFmpeg disiapkan di latar saat aplikasi dibuka.
- Ditutup di tengah konversi: `ExitRequested` ditahan → batal → tunggu antrian selesai (`.part` terhapus) → keluar.
- Aplikasi crash atau dimatikan paksa: Job Object Windows mematikan ffmpeg.

## Invarian

1. Webview tidak bisa menjalankan proses atau mengakses file secara bebas.
2. File pengguna tidak pernah ditimpa; file bernama normal selalu lengkap.
3. Semua input dari webview divalidasi; info file di-probe ulang di Rust.
4. `media/` bisa dites tanpa menjalankan aplikasi.
5. Satu proses ffmpeg konversi pada satu waktu.
