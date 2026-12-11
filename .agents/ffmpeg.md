# FFmpeg

Aturan menjalankan FFmpeg dan membangun argumennya untuk audio dan video. Baca sebelum mengubah `src/main/ffmpeg/*`, `queue.ts`, atau menambah format.

## Aturan umum

- Selalu `spawn(binary, argsArray)` lewat `runProcess`. Jangan pakai shell string.
- `-y` hanya untuk path dari `uniqueOutputPath` (file sementara `.part`). File yang sudah ada tidak boleh ditimpa.
- ffmpeg menulis ke `<output>.part` dengan muxer `-f` eksplisit (ekstensi `.part` tidak bisa ditebak). Setelah sukses, `convertFile` memberi nama akhir lewat hard link, yang gagal jika nama sudah ada, jadi tidak pernah menimpa. Drive tanpa hard link (FAT32/exFAT) memakai cek lalu rename.
- Output gagal atau dibatalkan dihapus oleh `convertFile`. Saat aplikasi ditutup, `index.ts` menunggu ffmpeg mati lalu menghapus `.part`.
- `runProcess` dengan `onStdout` tidak menampung stdout (hemat memori untuk file berjam-jam). stderr dibatasi 8000 karakter.
- Pesan error ffmpeg diterjemahkan di `describeFfmpegError`.
- Modul di `main/ffmpeg/` tidak boleh import `electron`.
- Binary ada di `app.asar.unpacked`; `toUnpackedPath` memetakan path dari `app.asar`.

## Versi alat

`ffmpeg-static` membawa **ffmpeg 6.1.1**, `ffprobe-static` membawa **ffprobe 4.0.2 (2018)**. ffprobe lama tidak mengenali interlaced pada DV dan tidak punya section `stream_side_data` (rotasi ada di `side_data_list` dari `-show_streams`). Logika yang menentukan kebenaran hasil harus mengandalkan ffmpeg (filter dan decoder), bukan hanya probe.

## Probe

`probeMedia` membaca: durasi, trek audio pertama (channel, sample rate, codec), dan trek video pertama (codec, ukuran, SAR, fps, `interlaced`/`progressive`, HDR, `pix_fmt`). Stream video berstatus `attached_pic` (cover art) diabaikan. Hanya trek pertama yang dikonversi (`-map 0:v:0`, `-map 0:a:0`).

## Audio

| Format | Encoder                            | Muxer  |
| ------ | ---------------------------------- | ------ |
| MP3    | `libmp3lame -b:a Nk`               | `mp3`  |
| M4A    | `aac -b:a Nk -movflags +faststart` | `ipod` |
| WAV    | `pcm_s16le`                        | `wav`  |
| FLAC   | `flac`                             | `flac` |

**WAV** (`wavArgs`, aturan di `wavTarget`):

- Selalu PCM 16-bit, maksimal stereo 48 kHz, header standar 44 byte tanpa metadata (`-map_metadata -1 -fflags +bitexact`). WAV extensible (5.1, di atas 48 kHz) dan chunk `LIST` tidak terbaca di sebagian software.
- 5.1 di-downmix ke stereo. 88,2/176,4 kHz turun ke 44,1 kHz dan 96/192 kHz ke 48 kHz. Mono dan sample rate ≤ 48 kHz dibiarkan.
- Jika hasil bisa **lebih dari 4 GB** (±6,2 jam stereo 48 kHz), pakai `-rf64 auto`. WAV biasa di atas 4 GB **rusak**, dan ffmpeg hanya memberi warning yang tersembunyi oleh `-v error`. Karena itu `audio` dan `durationSec` dari ffprobe wajib ada; jika tidak diketahui, RF64 dipilih demi aman.

**FLAC** menyimpan channel dan sample rate asli (5.1 dan hi-res tidak di-downmix).

## Video (MP4)

Output selalu MP4 (`-movflags +faststart`, `-max_muxing_queue_size 9999`).

- Hanya trek video dan audio pertama; subtitle, data GoPro, dan timecode tidak ikut.
- Audio selalu AAC 192k. Lebih dari 2 channel di-downmix ke stereo. Sumber tanpa audio menghasilkan MP4 tanpa audio.
- **Encode** (`buildEncodeVideoArgs`): H.264 (`libx264`, `-preset fast`, `-profile:v high`) atau H.265 (`libx265`, tag `hvc1`). CRF per kualitas ada di `VIDEO_CRF` (`shared/video.ts`). Hasil 8-bit 4:2:0 (`format=yuv420p`).
- **Rantai filter** (`videoFilters`): deinterlace → skala → HDR ke SDR → `yuv420p`.
  - Deinterlace selalu ada: `bwdif=mode=send_frame:parity=auto:deint=interlaced` (mengikuti tanda per frame dari decoder), atau `deint=all` jika probe yakin interlaced. **Jangan** diganti menjadi "hanya jika probe bilang interlaced": ffprobe lama tidak mengenali DV.
  - Skala (`scaleFilter`) menghasilkan piksel persegi (DV/DVD anamorfik dilebarkan), sisi pendek dibatasi `VIDEO_RESOLUTION_LIMIT`, dimensi genap, dan tidak memperbesar. Ditulis sebagai ekspresi ffmpeg karena rotasi video HP baru diterapkan sebelum filter. `scaleFilter` dan `outputDimensions` (untuk perkiraan) harus tetap rumus yang sama.
  - HDR (PQ/HLG) di-tonemap ke SDR BT.709 setelah skala (tonemap berat), dan hasilnya diberi tag BT.709.
- **Salin** (`buildCopyVideoArgs`): video disalin tanpa encode ulang, audio AAC disalin, codec audio lain (mis. AC-3 dari camcorder) di-encode ke AAC. HEVC diberi tag `hvc1`.
  - Hanya jika `canCopyVideo`: codec H.264/HEVC, pixel format 4:2:0 (HEVC juga 10-bit), **dan** wadah dengan timestamp yang benar (`COPY_SAFE_CONTAINERS`).
  - H.264 dari AVI yang disalin ke MP4 "sukses" tanpa error tetapi urutan frame salah. H.264 4:2:2/4:4:4 atau 10-bit sering tampil sebagai layar hitam di HP dan TV. Karena itu keduanya di-encode ulang.
  - Jika tidak aman, atau salin gagal (timestamp rusak pada file kamera), `queue.ts` mengulang dengan encode H.264 dan mengisi `JobUpdate.note`.
- **Verifikasi** (`verifyVideoOutput`): sebelum diberi nama akhir, MP4 harus punya trek video, punya audio jika sumbernya punya, dan durasi tidak terpotong (≥ 90% sumber). Menangkap hasil "sukses" yang sebenarnya tidak utuh.

## Menambah format audio

1. `shared/formats.ts`: tambah ke `AUDIO_FORMATS`, `AUDIO_FORMAT_INFO`, dan rumus di `estimateOutputSize`.
2. `main/ffmpeg/args.ts`: tambah encoder di `codecArgs` (cek dulu tersedia: `ffmpeg -encoders`).
3. `components/FormatGuide.vue`: tambah penjelasan kualitas dan kegunaan di `GUIDE`.
4. `tests/`: unit test argumen dan kasus integrasi (codec dan durasi output).

## Menambah format atau opsi video

Output video sengaja selalu MP4 (diputar di mana saja).

1. `shared/video.ts`: tambah ke `VIDEO_FORMATS`/`VIDEO_QUALITIES`/`VIDEO_RESOLUTIONS` dan labelnya, serta perkiraan (`H264_BITS_PER_PIXEL`, `TYPICAL_VIDEO_RATE`; ukur di mesin nyata).
2. `main/ffmpeg/videoArgs.ts`: encoder di `encoderArgs`. Validasi otomatis ikut daftar di `shared/video.ts`.
3. `components/VideoGuide.vue`: penjelasan cara kerja dan kegunaan.
4. `tests/video.integration.test.ts`: pakai `convertOne` (sudah memeriksa decode penuh, urutan frame, sumber tidak berubah, tanpa `.part`).

## Perkiraan waktu: hasil ukur

Pada PC 20 thread (Des 2026): H.264 `fast` 55–400 Mpx/dtk, H.265 `fast` 40–150 Mpx/dtk (tergantung isi video), salin ±1 GB/dtk dibatasi disk. `TYPICAL_VIDEO_RATE` sengaja dibulatkan ke bawah agar perkiraan konservatif di komputer yang lebih lambat.
