# Testing

Tes menjalankan FFmpeg sungguhan, karena yang dijaga adalah file hasil yang utuh dan tidak korup.

## Perintah

```bash
bun run test        # test TypeScript + Rust
bun run check       # Biome, rustfmt, clippy -D warnings
bun run typecheck
```

Sebelum menyatakan tugas selesai, ketiganya harus lolos.

## Isi tes

| Path                                | Isi                                                                                          |
| ----------------------------------- | -------------------------------------------------------------------------------------------- |
| `tests/domain.test.ts`              | Perkiraan ukuran/waktu, format tampilan, paritas aturan dengan Rust.                         |
| `tests/pro.test.ts`                 | Gabungan potongan, opsi tersimpan, peringatan, spesifikasi hasil.                            |
| `src-tauri/src/**` (`#[cfg(test)]`) | Parser progress dan ffprobe, pesan error, nama unik, commit `.part`, validasi input.         |
| `src-tauri/tests/parity.rs`         | Argumen ffmpeg identik dengan fixture; aturan sama dengan UI.                                |
| `src-tauri/tests/audio.rs`          | Setiap format, WAV standar 44 byte, tidak menimpa, 30 file, file rusak, batal.               |
| `src-tauri/tests/video.rs`          | Rekaman tiruan kamera (lihat di bawah).                                                      |
| `src-tauri/tests/pro.rs`            | Trek ganda, WAV 24-bit, ProRes/DNxHR, 10-bit, 50p, GPU, potongan, timecode, laporan.         |
| `src-tauri/tests/event.rs`          | DXV di berbagai ukuran layar (warna diperiksa), volume diukur ulang dengan `ebur128`, batal. |
| `src-tauri/tests/common/`           | Pemeriksaan bersama.                                                                         |

Sampel dibuat saat test berjalan di `src-tauri/target/tmp/`, dalam folder berspasi dan non-ASCII.

## Pemeriksaan wajib di setiap hasil konversi

1. Decode penuh `ffmpeg -xerror` (`assert_decodes_cleanly`).
2. Waktu frame terus naik (`assert_frames_in_order`, video).
3. Sumber tidak berubah (SHA-256) dan tanpa `.part` tersisa (`convert_one`).
4. Codec, ukuran, pixel format, channel, dan durasi sesuai harapan.

## Sampel kamera tiruan

MTS 1080i50 (field bergerak sungguhan) + AC-3 5.1, iPhone HEVC HLG rotasi 90°, DV anamorfik interlaced, MOD, MXF 4:2:2, WMV tanpa audio, H.264 4:4:4 ganjil, 4K, H.264 di AVI. Deinterlace dibuktikan dengan `idet`; salin dibuktikan identik lewat hash paket video.

## Menguji exe portable

- Jalankan dengan `WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=--remote-debugging-port=<port>`, lalu pakai Chrome DevTools Protocol.
- `window.__TAURI_INTERNALS__.invoke('probe_files' | 'start_queue', …)` memanggil command; drag & drop bisa disimulasikan dengan event `tauri://drag-drop`.
- Jika instance uji masih hidup, instance berikutnya langsung keluar (single instance).
- Dialog tutup adalah dialog asli Windows: tombolnya tidak punya pola UI Automation `Invoke`, kirim `BM_CLICK` ke handle-nya.
- Uji memakai `localStorage` aplikasi yang sama dengan pengguna; simpan dan pulihkan `reel.options` dan `reel.locale`.

## Aturan menambah tes

Fitur konversi baru harus punya integration test; fungsi murni baru harus punya unit test; bug nyata ditambahkan sebagai kasus tes.
