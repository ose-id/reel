// Kamus Inggris. Bentuknya menjadi tipe `Dictionary`, jadi bahasa lain wajib lengkap.
import type { AudioFormat } from '../bindings/AudioFormat'
import type { JobStatus } from '../bindings/JobStatus'
import type { Message } from '../bindings/Message'
import type { PathField } from '../bindings/PathField'
import type { QueueSummary } from '../bindings/QueueSummary'
import type { VideoFormat } from '../bindings/VideoFormat'
import type { VideoQuality } from '../bindings/VideoQuality'

/** Satu teks untuk tiap kode pesan dari Rust. */
export type Messages = {
  [Code in Message['code']]: (message: Extract<Message, { code: Code }>) => string
}

const FIELDS: Record<PathField, string> = { file: 'File path', outputDir: 'Output folder' }

const messages: Messages = {
  cancelled: () => 'Cancelled',
  noAudioTrack: () => 'This video has no audio track.',
  noVideoTrack: () => 'This file has no video track.',
  noMediaStreams: () => 'This file has neither a video nor an audio track.',
  unsupportedFile: (m) => `Not a supported video file (${m.extensions}).`,
  fileNotFound: () => 'File not found.',
  invalidPath: (m) => `${FIELDS[m.field]} is not valid.`,
  pathNotAbsolute: (m) => `${FIELDS[m.field]} must be an absolute path.`,
  outputDirNotFound: () => 'Output folder not found.',
  invalidQueue: () => 'The queue is empty or not valid.',
  invalidItem: () => 'A queue item is not valid.',
  duplicateItem: () => 'Duplicate queue item.',
  invalidBitrate: () => 'Invalid bitrate.',
  queueBusy: () => 'A queue is already running.',
  corruptMedia: () => 'The file is damaged or not a valid media file.',
  permissionDenied: () => 'No permission to read or write the file.',
  diskFull: () => 'The disk is full.',
  ffmpegFailed: (m) => `FFmpeg failed (code ${m.exit})${m.detail ? `: ${m.detail}` : '.'}`,
  processStart: (m) => `Could not start a process: ${m.detail}`,
  resultMissingVideo: () => 'The converted file has no video.',
  resultMissingAudio: () => 'The converted file lost its audio.',
  resultIncomplete: (m) =>
    `The converted file is incomplete (${m.output.toFixed(1)} of ${m.source.toFixed(1)} seconds).`,
  noFreeName: () => 'Could not find a free output file name.',
  fileAccess: (m) => `Could not access the file: ${m.detail}`,
  toolsCorrupt: () => 'The bundled FFmpeg is damaged. Download the app again.',
  toolsUnavailable: (m) => `Could not prepare FFmpeg: ${m.detail}`,
  openFolderFailed: (m) => `Could not open the folder: ${m.detail}`,
  copyFallback: (m) => `${m.codec || 'This'} video cannot be copied, so it was re-encoded to H.264.`,
}

const status: Record<JobStatus, string> = {
  waiting: 'Waiting',
  processing: 'Processing',
  done: 'Done',
  failed: 'Failed',
  cancelled: 'Cancelled',
}

const audioGuide: Record<AudioFormat, { quality: string; bestFor: string }> = {
  mp3: {
    quality: 'Lossy: some detail is removed to keep it small. At 192 kbps it is hard to tell from the source.',
    bestFor: 'Every device: phones, cars, speakers, old players.',
  },
  m4a: {
    quality: 'Lossy (AAC), more efficient than MP3: slightly clearer at the same bitrate.',
    bestFor: 'Phones, iPhone, iTunes, and modern players.',
  },
  wav: {
    quality:
      'Uncompressed 16-bit PCM, up to stereo 48 kHz (5.1 is downmixed) so any software can open it. Audio longer than about 6 hours is saved as RF64.',
    bestFor: 'Audio editing, CD burning, old software.',
  },
  flac: {
    quality:
      'Lossless: compressed without discarding anything. Keeps the source audio as is, including 5.1 and hi-res.',
    bestFor: 'Space-saving archives. Not every player or car stereo supports it.',
  },
}

const videoFormats: Record<VideoFormat, { label: string; short: string; how: string; bestFor: string }> = {
  h264: {
    label: 'MP4 H.264',
    short: 'H.264',
    how: 'Re-encodes to H.264. Interlaced footage (1080i camcorders, DV) is deinterlaced and iPhone HDR is converted to standard color.',
    bestFor: 'Every device: phones, TVs, WhatsApp, YouTube, video editors.',
  },
  h265: {
    label: 'MP4 H.265',
    short: 'H.265',
    how: 'Re-encodes to H.265 (HEVC): about 40% smaller than H.264 at similar quality, but about 3× slower.',
    bestFor: 'Space-saving archives, newer phones and TVs. Older Windows needs the HEVC codec to play it.',
  },
  copy: {
    label: 'MP4 copy',
    short: 'Copy',
    how: 'No re-encoding: the streams move into an MP4 container, so it is very fast and the picture is identical. Video other than H.264/H.265 (MPEG-2, DV, WMV) is re-encoded to H.264.',
    bestFor:
      'Camera files (MTS, M2TS, MOV, MKV) you want to open on a phone or editor. Interlaced footage stays interlaced; choose H.264 to fix it.',
  },
}

const qualities: Record<VideoQuality, string> = { small: 'Small', balanced: 'Balanced', high: 'High' }

export const en = {
  decimal: '.',
  units: { underSecond: '<1 s', second: 's', minute: 'min', hour: 'h' },
  app: { tagline: 'Video → audio / MP4', language: 'Language' },
  dialogs: { pickVideos: 'Choose videos', videoFilter: 'Video', pickFolder: 'Choose output folder' },
  kind: { title: 'Convert to', label: 'Output type', audio: 'Audio', video: 'Video' },
  folder: {
    title: 'Output folder',
    hint: 'Existing files are never overwritten. Duplicate names get (1), (2), and so on.',
    same: 'Same as the original file',
    change: 'Change…',
    reset: 'Reset',
  },
  guide: { about: (name: string) => `About ${name}`, bestFor: 'Best for', queueEstimate: 'Estimate for this queue:' },
  audio: {
    formatTitle: 'Audio format',
    bitrateTitle: 'Bitrate',
    bitrateHint: '128 small · 192 balanced · 320 maximum',
    perMinute: 'Size per minute of audio (MB)',
    quality: 'Quality',
    ceiling:
      'Quality cannot exceed the audio in the source video (usually AAC 128–256 kbps). WAV and FLAC keep that quality without lowering it further; they do not add to it.',
    guide: audioGuide,
  },
  video: {
    formatTitle: 'Video format',
    formats: videoFormats,
    qualityTitle: 'Quality',
    qualityLabel: 'Video quality',
    qualityHint: 'Small saves space · Balanced for everyday use · High for further editing',
    qualities,
    resolutionTitle: 'Resolution',
    resolutionLabel: 'Video resolution',
    resolutionHint: 'Limits the shorter side. Smaller videos are not upscaled.',
    sourceResolution: 'Original',
    how: 'How it works',
    roughEstimate:
      'Encoded sizes are rough estimates that depend on motion and noise. Videos that are already small (such as from WhatsApp) can get bigger.',
  },
  table: {
    file: 'File',
    duration: 'Length',
    result: 'Output',
    resultHint: 'Estimated size and time; replaced by real values when done',
    status: 'Status',
    add: 'Add files…',
    clearFinished: 'Clear finished',
    orDrop: 'or drop videos onto the window',
    actual: 'Actual',
    estimated: 'Estimate',
    remove: 'Remove from queue',
    removeNamed: (name: string) => `Remove ${name} from the queue`,
    progressOf: (name: string) => `Progress of ${name}`,
    noVideo: 'no video',
    noAudio: 'no audio',
  },
  status,
  actions: { openFolder: 'Open output folder', cancel: 'Cancel', cancelling: 'Cancelling…', start: 'Start' },
  empty: {
    reading: 'Reading videos…',
    drop: 'Drop videos here',
    or: 'or',
    pick: 'Choose files…',
    accepted: 'Accepted video formats',
    addTitle: 'Add videos',
    addDetail: 'Drop them on the window or choose files. Many at once is fine.',
    formatTitle: 'Pick a format',
    formatDetail: (summary: string) => `Now: ${summary}. Change it in the right panel.`,
    startTitle: 'Press Start',
    startDetail: (folder: string | null) => `Saved to ${folder ?? 'the same folder as the video'}.`,
  },
  overlay: {
    blocked: 'Wait for the conversion to finish',
    release: 'Release to add to the queue',
    accepted: (list: string) => `Accepted videos: ${list}`,
  },
  summary: {
    copy: (name: string) => `${name} (no re-encoding)`,
    lossless: (name: string) => `${name}, lossless`,
  },
  statusLine: {
    reading: 'Reading file…',
    readingOf: (done: number, total: number) => `Reading file ${done}/${total}…`,
    empty: 'The queue is empty',
    processing: (current: number, total: number, eta: string) => `Converting ${current} of ${total} · ~${eta} left`,
    files: (count: number) => `${count} ${count === 1 ? 'file' : 'files'}`,
    done: (count: number) => `${count} done`,
    failed: (count: number) => `${count} failed`,
    cancelled: (count: number) => `${count} cancelled`,
    estimate: (size: string, eta: string) => `estimate ${size}, ~${eta}`,
  },
  estimate: { took: (time: string) => `in ${time}`, left: (time: string) => `${time} left` },
  toasts: {
    close: 'Close',
    running: 'Files cannot be added while converting.',
    duplicates: (count: number) => `${count} ${count === 1 ? 'file is' : 'files are'} already in the queue.`,
    readFailed: (reason: string) => `Could not read files: ${reason}`,
    more: (count: number) => `…and ${count} more`,
    rejected: (count: number, list: string) => `${count} ${count === 1 ? 'file' : 'files'} rejected: ${list}`,
    finished: (summary: string) => `Finished: ${summary}.`,
  },
  result: ({ succeeded, failed, cancelled }: QueueSummary) =>
    [`${succeeded} succeeded`, failed ? `${failed} failed` : '', cancelled ? `${cancelled} cancelled` : '']
      .filter(Boolean)
      .join(', '),
  messages,
}

export type Dictionary = typeof en
