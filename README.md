# Reel

Aplikasi desktop Windows untuk mengambil audio dari video, atau mengubah video (termasuk rekaman kamera) jadi MP4. Semua proses berjalan lokal dengan FFmpeg.

- Input: MP4, MOV, MKV, AVI, WEBM, M4V, file kamera/camcorder (MTS, M2TS, TS, MOD, TOD, DV, MXF, MPG, VOB), 3GP, WMV, FLV. Bisa banyak file sekaligus (drag & drop), diproses berurutan.
- Output audio: MP3, M4A, WAV, FLAC. Output video: MP4 (H.264, H.265, atau salin tanpa encode ulang).
- Tidak pernah menimpa file (otomatis jadi `nama (1).mp4`). File hasil baru muncul setelah selesai dan lolos pemeriksaan.

## Video: pilih yang mana?

| Pilihan | Cara kerja                                                  | Cocok untuk                                        |
| ------- | ----------------------------------------------------------- | -------------------------------------------------- |
| H.264   | Encode ulang, kualitas Kecil/Seimbang/Tinggi                | Semua perangkat: HP, TV, WhatsApp, YouTube, editor |
| H.265   | ±40% lebih kecil dari H.264, encode ±3× lebih lama          | Arsip hemat ruang, HP & TV baru                    |
| Salin   | Pindah wadah ke MP4 tanpa encode: cepat, gambar sama persis | File kamera MTS/MOV yang ingin dibuka di HP/editor |

Rekaman kamera dirapikan otomatis saat encode: interlaced (1080i, DV) di-deinterlace, HDR iPhone diubah ke warna standar, video miring diputar, piksel anamorfik (DV/DVD) diluruskan. Mode Salin otomatis encode H.264 jika video tidak aman disalin (MPEG-2, DV, WMV, AVI).

## Audio: pilih yang mana?

| Format       | Kualitas                                             | Ukuran / menit      | Cocok untuk               |
| ------------ | ---------------------------------------------------- | ------------------- | ------------------------- |
| MP3 192 kbps | Lossy, sulit dibedakan dari aslinya                  | ±1,4 MB             | Semua perangkat           |
| M4A 192 kbps | Lossy, sedikit lebih jernih dari MP3 di bitrate sama | ±1,4 MB             | HP, iPhone, player modern |
| FLAC         | Lossless (isi sama dengan WAV)                       | ±5–8 MB             | Arsip                     |
| WAV          | Tanpa kompresi                                       | ±10–11 MB (±7× MP3) | Editing audio, CD         |

Kualitas tidak bisa melebihi audio di video asli. WAV dan FLAC hanya menjaga kualitas itu tanpa menurunkannya lagi.

## Pakai

Unduh `Reel-<versi>-portable.exe` dari [Releases](https://github.com/ose-id/reel/releases), lalu jalankan. Tidak perlu install. Atau bangun sendiri: hasilnya `release/Reel-<versi>-portable.exe`.

## Development

Butuh [Bun](https://bun.com).

```bash
bun install
bun run dev        # jalankan aplikasi
bun run test       # unit + integration test
bun run check      # lint & format (Biome)
bun run build:win  # buat .exe portable di release/
```

## Lisensi

Kode aplikasi: [MIT](LICENSE).

File `.exe` hasil build menyertakan binary FFmpeg dari [`ffmpeg-static`](https://github.com/eugeneware/ffmpeg-static) dan [`ffprobe-static`](https://github.com/joshwnj/ffprobe-static) yang mengandung komponen berlisensi GPL. Jika mendistribusikan `.exe`, patuhi lisensi GPL tersebut (sertakan info lisensi dan akses ke source FFmpeg).
