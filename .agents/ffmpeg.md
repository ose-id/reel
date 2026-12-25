# FFmpeg

Aturan menjalankan FFmpeg dan membangun argumennya untuk audio dan video. Baca sebelum mengubah `src-tauri/src/media/*`, `jobs.rs`, `queue.rs`, atau menambah format.

## Aturan umum

- FFmpeg dijalankan lewat `media::process` dengan argumen array. Jangan pakai shell.
- `-y` hanya untuk file `.part` milik aplikasi. File yang sudah ada tidak boleh ditimpa.
- ffmpeg menulis ke `<output>.part` dengan muxer `-f` eksplisit. Setelah sukses, `tempfile::TempPath::persist_noclobber` memberi nama akhir secara atomik tanpa menimpa (juga di FAT32/exFAT). Gagal atau batal: `TempPath` menghapus `.part` otomatis.
- stdout dibaca per baris (tidak ditampung); stderr hanya disimpan 8000 byte terakhir.
- Pesan error diterjemahkan di `describe_error`.
- Binary: `Tools` (`media/tools.rs`). Dev/test dari `src-tauri/binaries/`; rilis (`--features portable`) diekstrak dari exe ke `%LOCALAPPDATA%\com.ose.reel\ffmpeg\<versi>-<hash>\`.

## Versi alat

**ffmpeg dan ffprobe 9.1** (build _essentials_ gyan.dev). Versi dan SHA-256 dikunci di `scripts/prepare-ffmpeg.mjs`. Menaikkan versi: ubah keduanya, lalu jalankan semua test.

## Probe

`media::probe` membaca durasi, waktu mulai, timecode, semua trek audio (channel, sample rate, codec, judul/bahasa), dan trek video pertama (codec, ukuran, SAR, fps, `interlaced`/`progressive`, HDR, `pix_fmt`). Cover art (`attached_pic`) diabaikan.

## Trek audio

`media/tracks.rs`. Tanpa pilihan: `-map 0:a:0`. Beberapa trek digabung jadi stereo (`Mix`): tepat dua trek mono memakai `amerge` (kiri/kanan, volume tidak berubah), selain itu `amix`. `Split`: hasil audio = satu file per trek (`nama - track N`; jika satu gagal, semuanya dihapus), hasil video = beberapa trek.

## Potongan rekaman

Potongan MPEG-TS (`.mts`, `.m2ts`, `.ts`) disambung dengan protokol `concat:a|b`; durasi = jumlah semua potongan.

## Audio

| Format | Encoder                            | Muxer  |
| ------ | ---------------------------------- | ------ |
| MP3    | `libmp3lame -b:a Nk`               | `mp3`  |
| M4A    | `aac -b:a Nk -movflags +faststart` | `ipod` |
| WAV    | `pcm_s16le` atau `pcm_s24le`       | `wav`  |
| FLAC   | `flac`                             | `flac` |

**WAV** (`wav_args`, aturan di `Rules::wav_target` dan `wavTarget`):

- PCM 16-bit (default) atau 24-bit, maksimal stereo 48 kHz, header standar 44 byte tanpa metadata (`-map_metadata -1 -fflags +bitexact`). WAV extensible (5.1, di atas 48 kHz) dan chunk `LIST` tidak terbaca di sebagian software.
- 5.1 di-downmix ke stereo. 88,2/176,4 kHz turun ke 44,1 kHz dan 96/192 kHz ke 48 kHz. Mono dan sample rate ≤ 48 kHz dibiarkan.
- Jika hasil bisa **lebih dari 4 GB** (±6,2 jam stereo 48 kHz), pakai `-rf64 auto`. WAV biasa di atas 4 GB **rusak**, dan ffmpeg hanya memberi warning yang tersembunyi oleh `-v error`. Karena itu `audio` dan `durationSec` dari ffprobe wajib ada; jika tidak diketahui, RF64 dipilih demi aman.

**FLAC** menyimpan channel dan sample rate asli (5.1 dan hi-res tidak di-downmix).

## Video

H.264, H.265, dan salin menghasilkan MP4 (`-movflags +faststart`); ProRes dan DNxHR menghasilkan MOV. Semua memakai `-max_muxing_queue_size 9999`.

- Satu trek video; subtitle dan data GoPro tidak ikut.
- Timecode diteruskan dengan `-timecode` hanya untuk frame rate standar (`TIMECODE_RATES` di `jobs.rs`). Tanggal file hasil disamakan dengan sumber.
- Audio MP4 selalu AAC 192k. Lebih dari 2 channel di-downmix ke stereo. Sumber tanpa audio menghasilkan MP4 tanpa audio.
- **Encode** (`encode_args`): H.264 (`libx264`, `-preset fast`, `-profile:v high`) atau H.265 (`libx265`, tag `hvc1`). CRF per kualitas ada di `video.crf` (`shared/rules.json`). Hasil 8-bit 4:2:0 (`format=yuv420p`); H.265 boleh 10-bit (`yuv420p10le`, `main10`).
- **Format editing**: ProRes (`prores_ks`, profil Proxy/422/HQ, `yuv422p10le`) dan DNxHR (`dnxhd`, `dnxhr_lb`/`sq` 8-bit, `hqx` 10-bit) dengan audio `pcm_s24le`.
- **50p/60p** (`doubleRate`): hanya jika probe bilang interlaced, `bwdif=mode=send_field:deint=all`.
- **GPU** (`media/gpu.rs`): NVENC → Quick Sync → AMF, dicoba dengan encode beberapa frame karena encoder bisa terdaftar tanpa perangkat. Hanya H.264 dan H.265 8-bit; gagal diulang di CPU dengan `Message::GpuFallback`.
- **Rantai filter** (`filters`): deinterlace → skala → HDR ke SDR → format piksel.
  - Deinterlace selalu ada: `bwdif=mode=send_frame:parity=auto:deint=interlaced` (mengikuti tanda per frame dari decoder), atau `deint=all` jika probe yakin interlaced. **Jangan** diganti menjadi "hanya jika probe bilang interlaced": tidak semua rekaman ditandai benar di header.
  - Skala (`scale_filter`) menghasilkan piksel persegi (DV/DVD anamorfik dilebarkan), sisi pendek dibatasi `video.resolutionLimit`, dimensi genap, dan tidak memperbesar. Ditulis sebagai ekspresi ffmpeg karena rotasi video HP baru diterapkan sebelum filter. `scale_filter` dan `outputDimensions` (untuk perkiraan) harus tetap rumus yang sama.
  - HDR (PQ/HLG) di-tonemap ke SDR BT.709 setelah skala (tonemap berat), dan hasilnya diberi tag BT.709.
- **Salin** (`copy_args`): video disalin tanpa encode ulang, audio AAC disalin, codec audio lain (mis. AC-3 dari camcorder) di-encode ke AAC. HEVC diberi tag `hvc1`.
  - Hanya jika `Rules::can_copy_video`: codec H.264/HEVC, pixel format 4:2:0 (HEVC juga 10-bit), **dan** wadah dengan timestamp yang benar (`video.copySafeContainers`).
  - H.264 dari AVI yang disalin ke MP4 "sukses" tanpa error tetapi urutan frame salah. H.264 4:2:2/4:4:4 atau 10-bit sering tampil sebagai layar hitam di HP dan TV. Karena itu keduanya di-encode ulang.
  - Jika tidak aman, atau salin gagal (timestamp rusak pada file kamera), `jobs.rs` mengulang dengan encode H.264 dan mengisi `JobUpdate.note`.
- **Verifikasi** (`verify_video`): sebelum diberi nama akhir, hasil harus punya trek video, punya audio jika sumbernya punya, dan durasi tidak terpotong (≥ 90% sumber). Menangkap hasil "sukses" yang sebenarnya tidak utuh.

## Menambah format audio

1. `src-tauri/src/model.rs`: tambah varian `AudioFormat`.
2. `shared/rules.json`: ekstensi file.
3. `media/audio.rs`: argumen di `codec_args` (cek `ffmpeg -encoders`).
4. `src/domain/audio.ts` (`AUDIO_FORMATS`, label, perkiraan) dan teksnya di `src/i18n/{en,id}.ts` (`audio.guide`). Jika format juga tampil di landing: `landing/src/utils/sizeEstimates.ts` dan file konten.
5. Test: fixture argumen, kasus di `tests/audio.rs`, lalu `cargo test` (memperbarui `src/bindings/`).

## Menambah format atau opsi video

Hasil untuk dibagikan selalu MP4; format editing memakai MOV.

1. `model.rs` (varian enum), `shared/rules.json` (CRF, batas resolusi).
2. `media/video.rs` (argumen).
3. `src/domain/video.ts` (pilihan, perkiraan) dan teksnya di `src/i18n/{en,id}.ts` (`video.formats`, `video.qualities`).
4. Test di `tests/video.rs` dengan `convert_one` (decode penuh, sumber tidak berubah, tanpa `.part`) dan `assert_frames_in_order`.

## Fixture argumen

`src-tauri/tests/fixtures/ffmpeg_args.json` berisi argumen yang sudah teruji. Jika sengaja mengubah argumen, ubah fixture di commit yang sama dan jelaskan alasannya.

## Perkiraan waktu: hasil ukur

Pada PC 20 thread (Des 2026, FFmpeg 6.1.1): H.264 `fast` 55–400 Mpx/dtk, H.265 `fast` 40–150 Mpx/dtk (tergantung isi video), salin ±1 GB/dtk dibatasi disk. `TYPICAL_VIDEO_RATE` (`src/domain/video.ts`) sengaja dibulatkan ke bawah agar perkiraan konservatif di komputer yang lebih lambat.
