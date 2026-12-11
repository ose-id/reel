# Arsitektur

Batas proses, kepemilikan folder, alur data, dan invarian yang tidak boleh dilanggar. Baca ini sebelum mengubah struktur, kontrak IPC, atau alur antrian.

## Tiga lapisan

```
renderer (Vue 3, sandbox, tanpa Node)
   │  window.api.*  (typed, dari preload)
preload  (contextBridge, hanya import `electron` + file lokal)
   │  ipcRenderer.invoke / on
main     (Node, satu-satunya yang boleh akses file & spawn proses)
   │  spawn(binary, args[])  tanpa shell
ffmpeg / ffprobe  (binary dari ffmpeg-static / ffprobe-static)
```

- **Renderer** hanya menampilkan state dan mengirim aksi. Tidak ada `fs`, `path`, atau `child_process`.
- **Preload** hanya menerjemahkan `window.api` ke `ipcRenderer`. Tidak ada logika.
- **Main** memvalidasi semua input dari renderer, menjalankan antrian, dan mengurus proses ffmpeg.
- **`src/shared/`** dipakai ketiganya: tipe, konstanta format, dan rumus perkiraan. Tanpa import Node, Electron, atau DOM.

## Kepemilikan folder

| Folder              | Isi                                                                                  | Aturan                                                                                                                         |
| ------------------- | ------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------ |
| `src/shared/`       | `types.ts`, `formats.ts` (audio), `video.ts`, `estimate.ts`, `summary.ts`            | Murni (fungsi dan tipe). Dites langsung dengan `bun test`.                                                                     |
| `src/main/`         | `index.ts` (lifecycle), `window.ts`, `ipc.ts`, `validate.ts`, `queue.ts`, `files.ts` | Boleh import `electron`, kecuali `ffmpeg/` dan `queue.ts`/`files.ts`/`validate.ts` yang dijaga agar bisa dites tanpa Electron. |
| `src/main/ffmpeg/`  | `paths`, `args`, `videoArgs`, `process`, `probe`, `progress`, `convert`              | **Tidak boleh import `electron`.**                                                                                             |
| `src/preload/`      | `index.ts`, `index.d.ts`                                                             | Hanya jembatan `window.api`.                                                                                                   |
| `src/renderer/src/` | `App.vue`, `components/`, `composables/`, `utils/`                                   | Tanpa logika bisnis di komponen; state di composable.                                                                          |
| `tests/`            | `unit`, `convert.integration`, `video.integration`, `helpers`                        | Menjalankan FFmpeg sungguhan.                                                                                                  |
| `build/`            | `icon.svg` (sumber), `icon.png` (hasil `bun run icon`)                               |                                                                                                                                |
| `scripts/`          | `render-icon.mjs` (dijalankan dengan Electron)                                       |                                                                                                                                |

## Kontrak IPC

Semua nama channel ada di `IPC` (`src/shared/types.ts`) dan semua method di `MediaConverterApi`.

| Channel                    | `window.api`            | Arah            | Catatan                                                                        |
| -------------------------- | ----------------------- | --------------- | ------------------------------------------------------------------------------ |
| `dialog:select-files`      | `selectFiles()`         | invoke          | Dialog pilih video, filter dari `VIDEO_EXTENSIONS`.                            |
| `dialog:select-output-dir` | `selectOutputDir()`     | invoke          | Folder output.                                                                 |
| `media:probe`              | `probeFiles(paths)`     | invoke          | Mengembalikan `accepted` (dengan info ffprobe) dan `rejected` (dengan alasan). |
| `queue:start`              | `startQueue(request)`   | invoke          | Menjalankan antrian sampai selesai, mengembalikan `QueueSummary`.              |
| `queue:cancel`             | `cancel()`              | invoke          | Menghentikan ffmpeg yang berjalan dan membatalkan sisa antrian.                |
| `shell:open-folder`        | `openFolder(dir)`       | invoke          | `shell.openPath`, folder harus ada.                                            |
| `queue:job-update`         | `onJobUpdate(listener)` | main → renderer | `JobUpdate`: status, progress 0..1, hasil, error, `note`.                      |
| (lokal)                    | `getPathForFile(file)`  | sinkron         | `webUtils.getPathForFile`, karena `File.path` sudah dihapus Electron.          |

Menambah fitur = tambah method di `MediaConverterApi` → preload → handler di `ipc.ts` → validasi di `validate.ts`. Setiap argumen handler bertipe `unknown`.

## Alur antrian

1. **Tambah file** (drag & drop atau dialog): renderer memanggil `probeFiles` per kelompok 100 file (`useConverter`). Panggilan beruntun diserialkan (`addChain`) agar cek duplikat selalu melihat antrian terbaru.
2. **Mulai**: renderer mengirim `{ items: [{id, path}], options }`. Main memvalidasi lalu `QueueRunner.run` memproses **satu file sekaligus**.
3. **Per file** (`queue.ts`): validasi path → `probeMedia` ulang (data dari renderer tidak dipercaya) → pilih jalur audio atau video → `convertFile`.
4. **`convertFile`** (`ffmpeg/convert.ts`): ffmpeg menulis ke `<output>.part` → `verify` (video) → `commitOutput` memberi nama akhir tanpa pernah menimpa → hapus `.part` jika gagal atau dibatalkan.
5. **Progress**: ffmpeg `-progress pipe:1` → `ProgressParser` → dibatasi 100 ms → `queue:job-update`.
6. **Selesai**: ringkasan (`formatSummary`) lalu notifikasi OS dan toast.

Cabang khusus video: mode **Salin** mencoba `buildCopyVideoArgs`; jika video tidak aman disalin atau salin gagal, otomatis encode H.264 dan `JobUpdate.note` menjelaskan alasannya.

## State di renderer

- `useConverter`: antrian, opsi, aksi (tambah, mulai, batal), `measuredRates`. Satu-satunya tempat memanggil `window.api`.
- `useQueueEstimates`: ukuran dan ETA per baris serta total. Memakai `shared/estimate.ts`.
- `useFileDrop`, `useToasts`, `useNow`: drag & drop tingkat jendela, toast, dan waktu berjalan.
- Komponen menerima data lewat props dan mengirim aksi lewat emits.

## Perkiraan ukuran & waktu

Pintu masuknya `shared/estimate.ts` (`planWork`, `estimateSize`, `estimateSeconds`, `measureRate`). Audio memakai `TYPICAL_SPEED` (detik audio per detik), video memakai `TYPICAL_VIDEO_RATE` (piksel per detik untuk encode, byte per detik untuk salin). Angka tipikal adalah hasil ukur yang dibulatkan ke bawah. Saat antrian berjalan, kecepatan terukur per `WorkPlan.key` menggantikannya. Ukuran encode video hanya kisaran (bit per piksel), karena tergantung isi video.

## Siklus hidup aplikasi

- Satu instance (`requestSingleInstanceLock`).
- Saat ditutup: `before-quit` menahan keluar, membatalkan antrian, menunggu semua ffmpeg mati (`killAllProcesses`), menghapus `.part` (`removePartialFilesSync`), baru `app.quit()`.
- Jendela awal ±75% layar (dibatasi 960–1440 × 640–960), di tengah, bukan layar penuh.

## Invarian

1. Renderer tidak pernah menyentuh Node.
2. File pengguna tidak pernah ditimpa dan tidak pernah berisi hasil setengah jadi; yang bisa tertinggal saat crash hanya `.part`.
3. Semua input dari renderer divalidasi di `validate.ts`, dan info file di-probe ulang di main.
4. Modul di `main/ffmpeg/` bisa dites dengan `bun test` tanpa Electron.
5. Satu proses ffmpeg pada satu waktu; tidak ada konversi paralel.
