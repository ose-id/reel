# Dependensi

Selalu pakai **Bun** (bukan npm, yarn, atau pnpm). Rujuk dokumentasi resmi terbaru: electronjs.org, electron-vite.org, electron.build, tailwindcss.com, biomejs.dev, bun.com, vuejs.org.

## Versi (snapshot Des 2026)

| Paket                          | Versi     | Catatan                                                              |
| ------------------------------ | --------- | -------------------------------------------------------------------- |
| electron                       | 45.7.0    | Binary diunduh otomatis saat pertama dijalankan (tanpa postinstall). |
| electron-vite                  | 6.x       | `build.externalizeDeps` sudah default.                               |
| vite                           | 8.4.x     |                                                                      |
| vue                            | 3.5.47    | Ada di `devDependencies` karena di-bundle ke renderer.               |
| @vitejs/plugin-vue             | 6.1.x     |                                                                      |
| tailwindcss, @tailwindcss/vite | 4.3.5     |                                                                      |
| typescript                     | **6.0.x** | Lihat di bawah.                                                      |
| vue-tsc                        | 3.4.x     |                                                                      |
| @biomejs/biome                 | 2.6.10    |                                                                      |
| electron-builder               | 26.x      | v27 masih alpha.                                                     |
| ffmpeg-static, ffprobe-static  | 5.3 / 3.1 | ffmpeg 6.1.1, ffprobe 4.0.2.                                         |

## Alur perawatan

1. `bun outdated`
2. Baca release notes resmi tiap paket yang naik (GitHub Releases atau `CHANGELOG.md` repo-nya). Cari breaking change, deprecation, dan peningkatan yang bisa dimanfaatkan.
3. `bun update` (dalam rentang `^`)
4. `bun dedupe --check`, lalu `bun dedupe` jika ada duplikat
5. `bun install` (membersihkan `node_modules` agar sesuai lockfile)
6. Sesuaikan kode jika perlu, lalu `bun run check && bun run typecheck && bun run test`
7. Build exe dan uji langsung (lihat [testing.md](testing.md))

Versi yang sengaja ditahan: **TypeScript 7** dan **electron-builder 27**.

## Jebakan versi

- **TypeScript 6.x, bukan 7.** TS 7.0 (versi native/Go) tidak punya API programatik, padahal `vue-tsc` memakainya. Blog resmi TS 7 menyebut proyek Vue harus tetap di TS 6 sampai API baru hadir di TS 7.1. Jangan jalankan `bun update --latest` untuk `typescript`. `tsconfig.*.json` sudah siap untuk TS 7 (tanpa `baseUrl`, `moduleResolution: Bundler`, `types` eksplisit, `strict`), jadi pindah nanti cukup menaikkan versi.
- **electron-builder 26.** Rujuk docs `https://www.electron.build/v26/`, bukan halaman default (sudah v27).
- **Bun memblokir lifecycle script.** `ffmpeg-static` ada di `trustedDependencies` karena script install-nya yang mengunduh `ffmpeg.exe`. `electron-winstaller` sengaja tidak di-trust (hanya untuk installer Squirrel; kita portable).
- **`ffprobe-static` membawa binary semua OS.** `electron-builder.yml` hanya menyertakan win32/x64.
- **Biome untuk `.vue` masih experimental.** Lihat [conventions.md](conventions.md).
- `composite: true` di tsconfig membuat `*.tsbuildinfo` di root; sudah di `.gitignore`.
- Drag & drop memakai `webUtils.getPathForFile` (lewat `window.api.getPathForFile`), karena `File.path` sudah dihapus di Electron.
