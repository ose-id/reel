# Keamanan (Electron)

Aplikasi memproses file lokal dari pengguna dan menjalankan binary eksternal, jadi batas antara renderer dan main dijaga ketat. Jangan melonggarkan aturan ini tanpa alasan yang ditulis di PR.

## Aturan wajib

- `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`. Jangan diubah.
- Renderer tidak boleh akses Node. Fitur baru lewat `window.api` (lihat [architecture.md](architecture.md)).
- Setiap argumen handler IPC bertipe `unknown` dan divalidasi di `validate.ts`. Setiap handler memanggil `trustedWindow(event)`, yang memeriksa bahwa pengirim adalah frame utama jendela aplikasi.
- Preload hanya boleh import `electron` dan file lokal (sandbox tidak bisa `require` paket npm). Sejak Electron 45, preload ber-sandbox tidak punya modul `events`/`timers`/`url` dan global `Buffer`/`setImmediate`.
- Jangan daftarkan listener `session.webRequest` atau protocol interceptor, dan jangan aktifkan `webviewTag`. Sejak Electron 45, tanpa itu muat resource dan `file://` di renderer tidak menunggu main process dan preload sandbox lebih cepat.
- Selalu `spawn` dengan array argumen (tanpa shell). Jangan menggabungkan path ke string perintah.
- Semua info file di-probe ulang di main. Data dari renderer (durasi, ukuran) tidak dipercaya.
- Jangan pernah menimpa file pengguna (lihat [ffmpeg.md](ffmpeg.md)).

## Yang sudah diterapkan

- Izin (kamera, mikrofon, dll.) ditolak semua lewat `setPermissionRequestHandler`.
- `will-navigate` dicegah dan `setWindowOpenHandler` menolak semua. Pembatasan jaringan lewat CSP (meta tag di `index.html`).
- Satu instance aplikasi.
- `shell.openPath` hanya untuk folder yang ada (`validateDirectory`).
- Fuses (diatur di `electron-builder.yml`): `runAsNode` mati, `enableNodeOptionsEnvironmentVariable` mati, `enableNodeCliInspectArguments` mati, `enableCookieEncryption` hidup, `enableEmbeddedAsarIntegrityValidation` hidup, `onlyLoadAppFromAsar` hidup. `grantFileProtocolExtraPrivileges` dibiarkan default karena renderer dimuat dari `file://`.
- Saat aplikasi ditutup, semua ffmpeg dihentikan dan `.part` dibersihkan.

## Validasi input

`validate.ts` memeriksa: path absolut, tanpa karakter `\0`, panjang ≤ 32.767, ekstensi video yang didukung, file ada, id unik, maksimal 5.000 item, dan semua opsi (jenis hasil, format, bitrate, format/kualitas/resolusi video, folder output) terhadap daftar yang diizinkan di `shared/`. Keberadaan tiap file dicek ulang saat file itu diproses, supaya satu file yang hilang tidak menggagalkan seluruh antrian.

## Lisensi komponen

`ffmpeg-static` dan `ffprobe-static` membawa komponen berlisensi GPL. Lihat [release.md](release.md) untuk kewajiban saat mendistribusikan `.exe`.
