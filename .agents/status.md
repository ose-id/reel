# Status

Cakupan yang sudah ada, keterbatasan yang diketahui, dan ide lanjutan. Perbarui setiap rilis.

## Versi: 0.1.0 (rilis pertama)

### Sudah ada

- **Video → audio**: MP3, M4A, WAV, FLAC. Bitrate 128/192/320 untuk format lossy. WAV selalu standar (PCM 16-bit, maks. stereo 48 kHz, RF64 untuk hasil di atas 4 GB).
- **Video → MP4**: H.264, H.265, atau salin tanpa encode ulang. Kualitas Kecil/Seimbang/Tinggi dan resolusi Asli/1080p/720p.
- **Input**: format umum (MP4, MOV, MKV, AVI, WEBM, M4V, 3GP, WMV, FLV) dan file kamera/camcorder (MTS, M2TS, TS, MOD, TOD, DV, MXF, MPG, MPEG, VOB).
- **Perapian rekaman kamera** saat encode: deinterlace (1080i, DV), HDR ke SDR, rotasi video HP, piksel anamorfik, dimensi genap, 5.1 ke stereo.
- Antrian banyak file (drag & drop, sampai 5.000), diproses berurutan dengan progress per file, batal, buka folder output, notifikasi saat selesai.
- Perkiraan ukuran dan waktu per file dan total, diganti ukuran asli dan kecepatan terukur saat berjalan.
- File hasil tidak pernah menimpa file lain, selalu diverifikasi, dan tidak pernah setengah jadi.
- Dark mode mengikuti sistem, UI Bahasa Indonesia, ikon aplikasi, jendela awal besar tetapi bukan layar penuh.
- `.exe` portable x64 (±450 MB), buka ±1,5 dtk.

### Keterbatasan

- Hanya trek video dan audio **pertama**. Subtitle, trek audio tambahan, data GoPro, dan timecode tidak ikut.
- Rekaman AVCHD yang dipecah otomatis oleh kamera (`00000.MTS`, `00001.MTS`, …) dikonversi per file, belum digabung.
- Konversi satu per satu; tidak paralel.
- Perkiraan ukuran hasil encode hanya kisaran kasar (tergantung gerakan dan noise di video). Perkiraan waktu sebelum mulai sengaja konservatif.
- Jika aplikasi crash (bukan ditutup normal), file `.part` bisa tertinggal di folder output.
- Jalur FAT32/exFAT (flashdisk) untuk memberi nama akhir belum diuji di perangkat nyata.
- Exe belum ditandatangani, hanya Windows x64.
- Jika ffprobe 4.0.2 tidak mengenali interlaced (mis. DV), info video di antrian menulis "25 fps" alih-alih "25i"; deinterlace tetap diterapkan oleh ffmpeg.

### Ide lanjutan

- Gabung otomatis potongan AVCHD berurutan.
- Pilih trek audio atau subtitle.
- Konversi paralel untuk file kecil.
- Code signing dan auto-update.
- Pindah ke TypeScript 7 setelah vue-tsc mendukungnya (lihat [dependencies.md](dependencies.md)).
