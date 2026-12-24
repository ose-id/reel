# Rilis

Cara membangun `.exe` portable dan merilis versi baru lewat GitHub Releases. Repo: <https://github.com/ose-id/reel>.

## Pemilik dan lisensi

- Pemilik dan penulis: **OSE** (`author` di `package.json`, `authors` di `Cargo.toml`, `LICENSE`, `bundle.copyright` di `tauri.conf.json`). Jangan menulis nama perorangan di berkas lisensi atau metadata.
- Kode aplikasi: [Reel License](../LICENSE) (MIT ditambah syarat wajib mencantumkan kredit OSE). Format: `Copyright (c) 2026-present OSE`. Rilis v0.1.0 terbit dengan MIT dan tetap MIT.
- Identifier aplikasi: `com.ose.reel` (`tauri.conf.json`).
- **Kewajiban GPL.** Exe rilis menyertakan FFmpeg 9.1 (build gyan.dev, **GPLv3**). Karena setiap rilis melampirkan exe, setiap catatan rilis wajib memuat pemberitahuan lisensi FFmpeg (blok `> [!IMPORTANT]`) dan tautan ke sumbernya ([ffmpeg.org](https://ffmpeg.org/download.html)).

## Versi

Semantic versioning, mulai `1.0.0` (rilis resmi pertama): perubahan yang memutus perilaku menaikkan angka mayor, fitur baru angka minor, perbaikan angka patch. Sumber versi adalah `"version"` di `package.json` (dibaca `tauri.conf.json`); samakan juga `version` di `src-tauri/Cargo.toml`. Nama exe: `Reel-<versi>-portable.exe`.

## Membangun

```bash
bun install
bun run check && bun run typecheck && bun run test
bun run build:win      # hasil: release/Reel-<versi>-portable.exe + SHA-256
```

- `tauri build --no-bundle --features portable`: satu exe, FFmpeg ditanam (zstd), tanpa installer dan tanpa auto-update.
- FFmpeg diekstrak sekali per versi ke `%LOCALAPPDATA%\com.ose.reel\ffmpeg\` dan diverifikasi SHA-256.
- Butuh WebView2 di komputer pengguna (bawaan Windows 11 dan Windows 10 1803+).
- Exe belum ditandatangani, jadi SmartScreen bisa menampilkan peringatan.

Uji exe hasil build dengan cara di [testing.md](testing.md) sebelum merilis.

## Merilis di GitHub

**Setiap rilis wajib melampirkan exe portable.** Rilis tanpa exe dianggap belum selesai.

1. Naikkan `version` di `package.json` dan `src-tauri/Cargo.toml`, lalu `bun run check && bun run typecheck && bun run test`.
2. `bun run build:win`, lalu uji exe hasilnya (lihat [testing.md](testing.md)). Hitung checksum: `sha256sum "release/Reel-X.Y.Z-portable.exe"`.
3. Commit dan push ke `main`.
4. Buat rilis dengan tag `vX.Y.Z` yang menunjuk `main`, dan lampirkan exe sekaligus:

   ```bash
   gh release create vX.Y.Z "release/Reel-X.Y.Z-portable.exe" \
     --target main --title "vX.Y.Z" --notes-file catatan-rilis.md --latest
   ```

   Jika exe baru dilampirkan setelah rilis dibuat: `gh release upload vX.Y.Z "release/Reel-X.Y.Z-portable.exe"`. Nama file sengaja tanpa spasi (`productName: Reel`), karena GitHub mengganti spasi dengan titik sehingga nama aset berbeda dari file lokal.
5. Tulis SHA-256 exe di catatan rilis dan pastikan asetnya terunggah (`gh release view vX.Y.Z --json assets`). Ukuran exe ±40 MB seperti tampil di GitHub.

### Format catatan rilis

Mengikuti gaya rilis Techave (`Techave-Dev/active365`), dalam Bahasa Indonesia:

1. Satu paragraf pembuka dalam blockquote: apa yang dibawa rilis ini.
2. Tabel info: platform, versi, commit, stack, tanggal, versi sebelumnya.
3. `## 📣 Ringkasan`
4. `## 👀 Sorotan` dengan sub-judul per fitur.
5. Catatan penting memakai `> [!IMPORTANT]` atau `> [!NOTE]`.
6. `## ✅ Cara pakai`: unduh exe dari Assets, tabel nama file dan SHA-256, dan cara cek checksum.
7. `## 👉 Changelog`: tautan compare dan daftar per jenis (Enhancements, Fixes, Docs, Chore).
8. `### ❤️ Kontributor`.

## Metadata repositori

- Deskripsi satu kalimat berbahasa Inggris diawali satu emoji, seperti repo OSE lain, misalnya `🧩 Quickly clone Git repositories and open them in your favorite editor`.
- Tiga topik huruf kecil: teknologi utama dan domain (repo ini: `tauri`, `vue`, `ffmpeg`).
