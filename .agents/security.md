# Keamanan

Aplikasi memproses file lokal dan menjalankan binary eksternal, jadi batas webview ↔ Rust dijaga ketat. Rujukan: <https://v2.tauri.app/security/>.

## Aturan wajib

- **Tanpa plugin shell.** Webview tidak bisa menjalankan proses; FFmpeg hanya dipanggil dari Rust.
- Selalu argumen array (`media::process`), jangan string perintah atau shell.
- **Capabilities minimal** (`capabilities/default.json`): `core:default` dan `dialog:allow-open`. Tambah izin hanya jika benar-benar dipakai.
- **CSP ketat** di `tauri.conf.json`. Jangan memuat konten dari internet.
- Semua argumen command divalidasi (`validate.rs`); enum opsi ditolak saat deserialisasi jika tidak dikenal.
- Info file di-probe ulang di Rust; data dari webview tidak dipercaya.
- Angka bebas dari webview dibatasi: ukuran layar DXV harus di dalam `video.screen` (`validate.rs`). Target volume bukan angka bebas, hanya enum.
- Jangan pernah menimpa file pengguna (lihat [ffmpeg.md](ffmpeg.md)).
- `unwrap`/`expect` hanya untuk kondisi yang mustahil gagal (mis. `rules.json` tertanam); selebihnya `Result<_, AppError>`.

## Yang sudah diterapkan

- Navigasi webview dibatasi ke halaman aplikasi (`window.rs`).
- Plugin single-instance, didaftarkan pertama.
- Proses ffmpeg dalam Windows Job Object (`win32job`, `child_guard.rs`), ikut mati jika aplikasi mati.
- FFmpeg bawaan diverifikasi SHA-256 saat diekstrak; skrip build mengunci SHA-256 arsip unduhan.
- `open_folder` hanya untuk folder yang ada.
- `open_result`/`reveal_result` hanya menerima hasil yang dibuat sesi ini (`AppState.results`): membuka path sembarang dari webview bisa menjalankan program.
- Folder dibuka tanpa mengikuti tautan simbolik, dengan batas kedalaman dan `maxItems`.
- Sel laporan CSV yang diawali `=`, `+`, `-`, `@` diberi apostrof (mencegah rumus spreadsheet).

## Lisensi komponen

FFmpeg yang ditanam berlisensi GPLv3. Lihat [release.md](release.md).
