# Status

Cakupan yang sudah ada, keterbatasan yang diketahui, dan ide lanjutan. Perbarui setiap rilis.

## Versi: 1.0.0 (Tauri)

Migrasi dari Electron ke Tauri 2 (lihat [issue #1](https://github.com/ose-id/reel/issues/1)). v1.0.0 adalah rilis resmi pertama; v0.1.0 adalah rilis Electron.

### Sudah ada

- **Video → audio**: MP3, M4A, WAV, FLAC. Bitrate 128/192/320 untuk format lossy. WAV selalu standar (PCM 16-bit, maks. stereo 48 kHz, RF64 untuk hasil di atas 4 GB).
- **Video → MP4**: H.264, H.265, atau salin tanpa encode ulang. Kualitas Kecil/Seimbang/Tinggi dan resolusi Asli/1080p/720p.
- **Input**: format umum (MP4, MOV, MKV, AVI, WEBM, M4V, 3GP, WMV, FLV) dan file kamera/camcorder (MTS, M2TS, TS, MOD, TOD, DV, MXF, MPG, MPEG, VOB).
- **Perapian rekaman kamera** saat encode: deinterlace, HDR ke SDR, rotasi video HP, piksel anamorfik, dimensi genap, 5.1 ke stereo.
- Antrian banyak file (drag & drop, sampai 5.000), progress per file, batal, buka folder output, notifikasi.
- Perkiraan ukuran dan waktu, diganti ukuran asli dan kecepatan terukur saat berjalan.
- File hasil tidak pernah menimpa file lain, diverifikasi, dan tidak pernah setengah jadi; ffmpeg ikut mati jika aplikasi mati.
- Satu `.exe` portable dengan FFmpeg 9.1 di dalamnya.
- UI dua bahasa: Inggris (default) dan Indonesia.
- Landing page di `landing/` (belum di-deploy); tombol unduh mengikuti rilis GitHub terbaru.

### Keterbatasan

- Hanya trek video dan audio **pertama**.
- Potongan AVCHD (`00000.MTS`, …) dikonversi per file, belum digabung.
- Konversi satu per satu.
- Perkiraan ukuran encode hanya kisaran kasar; perkiraan waktu sebelum mulai konservatif (diukur dengan FFmpeg 6.1.1).
- Jika aplikasi crash, file `.part` bisa tertinggal di folder output.
- Butuh WebView2; exe portable tidak memasangkannya.
- Exe portable tidak mendaftarkan nama pengirim notifikasi ke Windows (toast tetap terkirim).
- Exe belum ditandatangani, hanya Windows x64.

### Ide lanjutan

- Gabung otomatis potongan AVCHD berurutan.
- Pilih trek audio atau subtitle.
- Konversi paralel untuk file kecil.
- Code signing dan auto-update.
- Pindah ke TypeScript 7 dan Tauri 3 setelah stabil (lihat [dependencies.md](dependencies.md)).
