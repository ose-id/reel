# Dependensi

Frontend selalu pakai **Bun**; backend Rust pakai Cargo. Rujuk dokumentasi resmi terbaru: v2.tauri.app, doc.rust-lang.org, docs.rs, ffmpeg.org, vuejs.org, vite.dev, tailwindcss.com, biomejs.dev, bun.com.

## Versi (snapshot Des 2026)

| Komponen                                             | Versi                | Catatan                            |
| ---------------------------------------------------- | -------------------- | ---------------------------------- |
| Tauri (crate, CLI)                                   | 2.13.1               | 3.0 masih alpha; jangan dipakai.   |
| Plugin dialog, notification, opener, single-instance | 2.x                  |                                    |
| win32job                                             | 2                    | Job Object Windows.                |
| tempfile, thiserror, ts-rs, zstd, sha2               | 3, 2, 12, 0.14, 0.11 | zstd hanya untuk fitur `portable`. |
| Rust                                                 | 1.100 (MSRV 1.92)    |                                    |
| FFmpeg / ffprobe                                     | 9.1                  | `scripts/prepare-ffmpeg.mjs`.      |
| vue, vite, tailwindcss                               | 3.5, 8.4, 4.3        |                                    |
| typescript                                           | **6.0.x**            | Lihat di bawah.                    |
| Bun                                                  | 1.5                  | Workspace `landing` + catalog.     |
| @biomejs/biome                                       | 2.6.12               |                                    |

## Alur perawatan

1. `bun outdated` dan `cargo update --dry-run --manifest-path src-tauri/Cargo.toml`
2. Baca release notes resmi tiap paket/crate yang naik.
3. `bun update`, `bun dedupe --check`, `cargo update`
4. `bun run check && bun run typecheck && bun run test`, build exe, dan uji langsung.

Versi yang sengaja ditahan: **TypeScript 7** dan **Tauri 3**.

## Jebakan versi

- **`bun check` menjalankan script `check` proyek ini** (Biome, rustfmt, clippy), bukan type checker bawaan Bun 1.5. Type check tetap `bun run typecheck`; type checker bawaan mengikuti TypeScript 7.
- Versi vue, vite, tailwind, typescript, dan vue-tsc ada di `workspaces.catalog`; naikkan di sana (lihat `bun outdated`).
- **TypeScript 6.x, bukan 7.** TS 7.0 tidak punya API programatik yang dipakai `vue-tsc`. Jangan jalankan `bun update --latest` untuk `typescript`.
- **Biome untuk `.vue` masih experimental.** Lihat [conventions.md](conventions.md).
- `bun run icon` menghasilkan banyak ikon; yang disimpan hanya `src-tauri/icons/icon.ico` dan `icon.png`.
- FFmpeg tidak di-commit (`src-tauri/binaries/`); `prepare:ffmpeg` mengunduh sekali dan memverifikasi SHA-256. Ekstraksi memakai `tar.exe` bawaan Windows.
