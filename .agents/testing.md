# Testing

Tes menjalankan FFmpeg sungguhan (bukan mock), karena yang dijaga adalah file hasil yang utuh dan tidak korup.

## Perintah

```bash
bun run test        # semua tes (±80 dtk)
bun run check       # lint + format
bun run typecheck   # tsc (main/preload/test) + vue-tsc (renderer)
```

Sebelum menyatakan tugas selesai, ketiganya harus lolos.

## Isi tes

| File                                | Isi                                                                                                                                                                     |
| ----------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `tests/unit.test.ts`                | Logika murni: path unik, parser progress, argumen ffmpeg audio dan video, rumus ukuran/waktu, probe, validasi input renderer, format tampilan.                          |
| `tests/convert.integration.test.ts` | Audio lewat `QueueRunner` ke setiap format, WAV standar (header 44 byte, isi identik dengan decode ffmpeg), tabrakan nama, 30 file sekaligus, file rusak, batal, probe. |
| `tests/video.integration.test.ts`   | MP4 dari rekaman tiruan kamera. Lihat di bawah.                                                                                                                         |
| `tests/helpers.ts`                  | `expectDecodesCleanly`, `listFiles`, `sha256`, `ffmpeg`.                                                                                                                |

Folder uji sengaja berisi spasi dan karakter non-ASCII (`folder uji spasi ñ 日本語`) untuk memastikan `spawn` tanpa shell aman.

## Pemeriksaan wajib di setiap hasil konversi

1. **Decode penuh** dengan `ffmpeg -xerror` (`expectDecodesCleanly`): satu error decode pun berarti file korup.
2. **Urutan waktu frame terus naik** (`expectFramesInOrder`, video): timestamp rusak tidak membuat decode gagal tetapi membuat gambar tersendat.
3. **Sumber tidak berubah** (`sha256` sebelum dan sesudah).
4. **Tidak ada `.part` tersisa**, dan folder output hanya berisi file hasil.
5. Codec, ukuran gambar, pixel format, channel audio, dan durasi sesuai harapan (diperiksa dengan ffprobe).

## Sampel kamera tiruan (`video.integration.test.ts`)

Dibuat dengan ffmpeg saat tes berjalan:

- MTS 1080i50 dengan field bergerak sungguhan + AC-3 5.1 (deinterlace dibuktikan dengan filter `idet`).
- iPhone HEVC 10-bit HLG (HDR) dengan rotasi 90°.
- DV 720×576 anamorfik interlaced (ffprobe lama tidak mengenali interlaced-nya).
- MOD (MPEG-2 PS, ekstensi huruf besar), MXF 4:2:2, WMV tanpa audio.
- H.264 4:4:4 dimensi ganjil (641×361), 4K, H.264 ber-B-frame di AVI.

Pembuktian khusus: mode Salin identik dengan sumber (hash paket video), file terpotong (kamera mati mendadak) tetap menghasilkan MP4 yang bisa diputar, dan batal di tengah encode tidak meninggalkan file.

## Aturan menambah tes

- Fitur konversi baru harus punya integration test.
- Fungsi murni baru harus punya unit test.
- Bug yang ditemukan lewat pengamatan nyata ditambahkan sebagai kasus tes, bukan hanya diperbaiki.
- Hindari tes yang bergantung pada waktu tembok; gunakan progress atau status.

## Stress test manual (Des 2026)

Hasilnya sudah dicek dan tidak perlu diulang setiap perubahan, tetapi ulangi jika menyentuh `convert.ts`, `process.ts`, atau `queue.ts`:

- Video 2,2 GB / 18 menit ke 4 format audio dan ke MP4 (salin 7 dtk, H.264 150 dtk): semua utuh, durasi pas, memori proses ≤ 55 MB.
- 120 file di `.exe` dengan drop ganda: tepat 120 baris, semua selesai, tanpa duplikat.
- WAV 6,25 jam: RF64 4,3 GB valid, bagian di atas 4 GB bisa diputar.
- Tutup normal di tengah konversi: ffmpeg mati dan `.part` terhapus. Matikan paksa: tidak ada file bernama normal yang setengah jadi.

## Menguji `.exe` portable

- Jalankan exe dengan `--remote-debugging-port=<port>` lalu pakai Chrome DevTools Protocol (`Runtime.evaluate`) untuk memanggil `window.api` dan mengukur waktu buka (target ±1,5 dtk).
- Tutup lewat `window.close()`. **Jangan** matikan proses pembungkus (`...-portable.exe`): folder ekstraksi ±450 MB tertinggal di `%TEMP%`.
- Jika ada instance uji yang masih hidup, instance berikutnya langsung keluar (single instance lock); pastikan proses lama sudah mati.
