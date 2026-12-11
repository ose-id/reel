# Rilis

Cara membangun `.exe` portable dan merilis versi baru lewat GitHub Releases. Repo: <https://github.com/ose-id/media-converter>.

## Pemilik dan lisensi

- Pemilik dan penulis: **OSE** (`author` di `package.json`, `LICENSE`, `copyright` di `electron-builder.yml`). Jangan menulis nama perorangan di berkas lisensi atau metadata.
- Kode aplikasi: [MIT](../LICENSE). Format: `Copyright (c) 2026-present OSE`.
- `appId` dan `AppUserModelId`: `com.ose.mediaconverter` (harus sama di `electron-builder.yml` dan `src/main/index.ts`).
- **Kewajiban GPL.** `.exe` hasil build menyertakan FFmpeg dari [`ffmpeg-static`](https://github.com/eugeneware/ffmpeg-static) dan [`ffprobe-static`](https://github.com/joshwnj/ffprobe-static), yang mengandung komponen berlisensi GPL. Saat mendistribusikan `.exe` (misalnya melampirkannya ke GitHub Release), sertakan pemberitahuan lisensi dan tautan ke sumber FFmpeg di catatan rilis.

## Versi

Semantic versioning. Versi saat ini `0.x`: antarmuka dan perilaku masih bisa berubah. Satu-satunya sumber versi adalah `"version"` di `package.json`; nama exe (`Media Converter-<versi>-portable.exe`) diturunkan darinya.

## Membangun

```bash
bun install
bun run check && bun run typecheck && bun run test
bun run build:win      # hasil: release/Media Converter-<versi>-portable.exe
```

Pengaturan portable (`electron-builder.yml`):

- Target `portable` x64 saja. Tidak ada installer dan tidak ada auto-update.
- Exe portable mengekstrak seluruh aplikasi ke `%TEMP%` setiap kali dibuka. Karena itu `portable.useZip: true` dan `compression: store`: buka ±1,5 dtk (dengan 7z/LZMA bawaan ±11,6 dtk), tetapi exe ±450 MB. Setiap MB yang ditambahkan ke paket memperlambat startup. `electronLanguages` dibatasi ke `id` dan `en-US`.
- `asarUnpack` untuk `ffmpeg-static` dan `ffprobe-static` (binary tidak bisa dijalankan dari dalam `app.asar`).
- Exe belum ditandatangani (tanpa code signing), jadi Windows SmartScreen bisa menampilkan peringatan.

Uji exe hasil build dengan cara di [testing.md](testing.md) sebelum merilis. Ukur waktu buka dari exe, bukan dari `win-unpacked`.

## Merilis di GitHub

1. Naikkan `version` di `package.json`, lalu `bun run check && bun run typecheck && bun run test`.
2. Commit dan push ke `main`.
3. Buat rilis dengan tag `vX.Y.Z` yang menunjuk `main`:

   ```bash
   gh release create vX.Y.Z --target main --title "vX.Y.Z" --notes-file catatan-rilis.md
   ```

4. Lampirkan exe portable hanya jika memang akan didistribusikan (lihat kewajiban GPL di atas), dan tulis SHA-256-nya di catatan.

### Format catatan rilis

Mengikuti gaya rilis Techave (`Techave-Dev/active365`), dalam Bahasa Indonesia:

1. Satu paragraf pembuka dalam blockquote: apa yang dibawa rilis ini.
2. Tabel info: platform, versi, commit, stack, tanggal, versi sebelumnya.
3. `## 📣 Ringkasan`
4. `## 👀 Sorotan` dengan sub-judul per fitur.
5. Catatan penting memakai `> [!IMPORTANT]` atau `> [!NOTE]`.
6. `## ✅ Upgrade`: cara memakai versi baru.
7. `## 👉 Changelog`: tautan compare dan daftar per jenis (Enhancements, Fixes, Docs, Chore).
8. `### ❤️ Kontributor`.

## Metadata repositori

- Deskripsi satu kalimat berbahasa Inggris diawali satu emoji, seperti repo OSE lain, misalnya `🧩 Quickly clone Git repositories and open them in your favorite editor`.
- Tiga topik huruf kecil: teknologi utama dan domain (repo ini: `electron`, `vue`, `ffmpeg`).
