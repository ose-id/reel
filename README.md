<p align="center">
  <img src="src/assets/icon.svg" alt="Reel logo" width="64" height="64">
</p>

<h1 align="center">Reel</h1>

<p align="center">
  Turn camera footage into MP4 or editing files, or pull the audio out of a video. A portable Windows app; everything
  runs on your own PC.
</p>

<p align="center">
  <a href="https://github.com/ose-id/reel/releases"
    ><img alt="Release" src="https://img.shields.io/github/v/release/ose-id/reel?color=18181b"></a
  >
  <img alt="Platform" src="https://img.shields.io/badge/platform-Windows%20x64-18181b">
  <a href="LICENSE"
    ><img alt="License: credit OSE" src="https://img.shields.io/badge/license-credit%20OSE%20required-18181b"></a
  >
</p>

<img alt="Reel converting camera recordings to MP4" src="docs/tour/en-3.png">

## Features

- **Video → audio:** MP3, M4A, WAV (16 or 24-bit), FLAC.
- **Video → MP4:** H.264, H.265 (8 or 10-bit), or copy without re-encoding; optionally on the GPU.
- **Video → editing files:** ProRes or DNxHR in MOV, with 24-bit PCM audio.
- **Video → event screens:** DXV (the Resolume codec) in MOV at any screen size, such as an LED wall: fit, fill, or stretch.
- **Volume:** optionally normalize to -14 LUFS (online) or -23 LUFS (EBU R128, broadcast).
- **Audio tracks:** pick any of them, mix them to stereo, or keep them separate.
- **Camera files:** MTS/M2TS, MOD/TOD, DV, MXF, MPG/VOB, iPhone MOV, and common formats (MP4, MKV, AVI, WEBM, 3GP, WMV, FLV).
- **Batch queue:** drop files or whole camera cards, or use "Open with". Split AVCHD recordings are joined back
  together. Progress, cancel, size and time estimates, a warning when something will be reduced, and an optional CSV
  report.
- **Safe:** existing files are never overwritten (you get `name (1).mp4`), and a result appears only after it finishes and passes a check.
- **English and Indonesian.** English by default; switch in the top right corner.

## Use it

Download `Reel-<version>-portable.exe` from [Releases](https://github.com/ose-id/reel/releases) and run it. One file, nothing to install.

The exe is not code-signed yet, so SmartScreen may warn you. Compare the SHA-256 in the release notes.

## System support

| System                             | Status                      |
| ---------------------------------- | --------------------------- |
| Windows 11, 64-bit                 | Supported; built and tested |
| Windows 10, 64-bit (1803 or newer) | Should work; not tested yet |
| macOS, Linux, 32-bit Windows       | Not supported               |

It needs [WebView2](https://developer.microsoft.com/microsoft-edge/webview2/) (ships with Windows 11 and Windows 10 1803 or newer) and about 260 MB of disk: the exe plus FFmpeg, unpacked on first run. No admin rights and no internet connection.

## Video: which one?

| Option | How it works                                     | Good for                                              |
| ------ | ------------------------------------------------ | ----------------------------------------------------- |
| H.264  | Re-encodes, quality Small / Balanced / High      | Every device: phones, TVs, WhatsApp, YouTube, editors |
| H.265  | About 40% smaller than H.264, about 3× slower    | Space-saving archives, newer phones and TVs           |
| Copy   | Moves into MP4 without encoding: fast, identical | MTS/MOV camera files to open on a phone or editor     |
| ProRes | Proxy, 422, or 422 HQ in MOV; very large files   | Editing in Premiere, Final Cut, Resolve               |
| DNxHR  | LB, SQ, or HQX in MOV; very large files          | Editing in Avid, Resolve                              |
| DXV    | DXT1 in MOV, no transparency; large files        | LED screens and projection from VJ software           |

DXV output has not been tested inside Resolume yet, so try one file before a show.

Camera recordings are fixed up when encoding: interlaced footage (1080i, DV) is deinterlaced, iPhone HDR is converted to standard color, sideways video is rotated, and anamorphic pixels (DV/DVD) are squared. Copy re-encodes to H.264 when a stream cannot be copied safely (MPEG-2, DV, WMV, AVI).

## Audio: which one?

| Format       | Quality                                           | Size per minute         | Good for                       |
| ------------ | ------------------------------------------------- | ----------------------- | ------------------------------ |
| MP3 192 kbps | Lossy, hard to tell from the source               | About 1.4 MB            | Every device                   |
| M4A 192 kbps | Lossy, slightly clearer than MP3 at the same rate | About 1.4 MB            | Phones, iPhone, modern players |
| FLAC         | Lossless (same content as WAV)                    | About 5–8 MB            | Archives                       |
| WAV          | Uncompressed                                      | About 10–11 MB (7× MP3) | Audio editing, CDs             |

Quality cannot exceed the audio in the source video. WAV and FLAC keep it without lowering it further.

## Landing page

The download page lives in [`landing/`](landing/) (Vue + Vite, a Bun workspace): `bun run landing:dev`.

## Development

Built with [Tauri 2](https://v2.tauri.app/) (Rust), Vue 3 and Tailwind CSS. You need [Bun](https://bun.com), [Rust](https://rustup.rs/) and the [Tauri prerequisites for Windows](https://v2.tauri.app/start/prerequisites/).

```bash
bun install
bun run dev        # run the app (downloads FFmpeg once)
bun run test       # TypeScript and Rust tests
bun run check      # lint and format (Biome, rustfmt, clippy)
bun run build:win  # build the portable exe into release/
```

Notes for contributors and AI agents (in Indonesian) are in [AGENTS.md](AGENTS.md).

## License

App code: [Reel License](LICENSE), © 2026-present [OSE](https://www.ose.web.id). It is MIT with one firm extra condition: **any project that uses this source code must visibly credit OSE**, whatever kind of project it is (open or closed, commercial or not). Put it in your README and, if you have a UI or website, somewhere users can see it:

> Based on Reel by OSE (https://www.ose.web.id)

Using the app itself needs no credit.

The release exe bundles [FFmpeg](https://ffmpeg.org/) 9.1 ([gyan.dev](https://www.gyan.dev/ffmpeg/builds/) build, GPLv3). FFmpeg source is available at [ffmpeg.org](https://ffmpeg.org/download.html).
