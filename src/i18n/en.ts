// Kamus Inggris. Bentuknya menjadi tipe `Dictionary`, jadi bahasa lain wajib lengkap.
import type { AudioFormat } from '../bindings/AudioFormat'
import type { JobStatus } from '../bindings/JobStatus'
import type { Loudness } from '../bindings/Loudness'
import type { Message } from '../bindings/Message'
import type { PathField } from '../bindings/PathField'
import type { QueueSummary } from '../bindings/QueueSummary'
import type { ScreenFit } from '../bindings/ScreenFit'
import type { VideoFormat } from '../bindings/VideoFormat'
import type { VideoQuality } from '../bindings/VideoQuality'

/** Satu teks untuk tiap kode pesan dari Rust. */
type Messages = {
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
  invalidScreenSize: () => 'The screen size is not valid.',
  loudnessSkipped: () => 'The audio is silent or too short to measure, so its volume was not changed.',
  trackNotFound: () => 'The chosen audio track is not in this file.',
  gpuFallback: () => 'GPU encoding was not possible, so the CPU was used.',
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
      'Uncompressed PCM, 16-bit or 24-bit, up to stereo 48 kHz (5.1 is downmixed) so any software can open it. Files over 4 GB are saved as RF64.',
    bestFor: 'Audio editing, CD burning, old software.',
  },
  flac: {
    quality:
      'Lossless: compressed without discarding anything. Keeps the source audio as is, including 5.1 and hi-res.',
    bestFor: 'Space-saving archives. Not every player or car stereo supports it.',
  },
}

const videoFormats: Record<
  VideoFormat,
  { label: string; short: string; meaning: string; how: string; bestFor: string }
> = {
  h264: {
    label: 'MP4 H.264',
    short: 'H.264',
    meaning: 'Plays everywhere',
    how: 'Re-encodes to H.264. Interlaced footage (1080i camcorders, DV) is deinterlaced and iPhone HDR is converted to standard color.',
    bestFor: 'Every device: phones, TVs, WhatsApp, YouTube, video editors.',
  },
  h265: {
    label: 'MP4 H.265',
    short: 'H.265',
    meaning: 'Smaller, slower',
    how: 'Re-encodes to H.265 (HEVC): about 40% smaller than H.264 at similar quality, but about 3× slower.',
    bestFor: 'Space-saving archives, newer phones and TVs. Older Windows needs the HEVC codec to play it.',
  },
  prores: {
    label: 'ProRes 422',
    short: 'ProRes',
    meaning: 'Premiere, Final Cut',
    how: 'Re-encodes to Apple ProRes 422 (10-bit 4:2:2) in a MOV file with 24-bit PCM audio. Every frame is complete, so editing is smooth. Files are very large.',
    bestFor: 'Editing and color work, especially on Mac.',
  },
  dnxhr: {
    label: 'DNxHR',
    short: 'DNxHR',
    meaning: 'Avid, Resolve',
    how: 'Re-encodes to Avid DNxHR (4:2:2) in a MOV file with 24-bit PCM audio. HQX keeps 10-bit; LB and SQ are 8-bit. Files are very large.',
    bestFor: 'Editing on Windows and in Avid.',
  },
  dxv: {
    label: 'DXV',
    short: 'DXV',
    meaning: 'Resolume codec',
    how: 'Re-encodes to DXV (DXT1, the "Normal Quality, No Alpha" kind) in a MOV file with 16-bit PCM audio. Transparency is not kept. Files are large.',
    bestFor:
      'LED screens and projection from VJ software such as Resolume. Not yet tested inside Resolume, so try one file before the show.',
  },
  copy: {
    label: 'MP4 copy',
    short: 'Copy',
    meaning: 'No re-encoding',
    how: 'The streams move into an MP4 container, so it is very fast and the picture is identical. Video other than H.264/H.265 (MPEG-2, DV, WMV) is re-encoded to H.264. Audio other than AAC (AC-3, PCM) becomes AAC; use ProRes or DNxHR to keep PCM.',
    bestFor:
      'Camera files (MTS, M2TS, MOV, MKV) you want to open on a phone or editor. Interlaced footage stays interlaced; choose H.264 to fix it.',
  },
}

const qualities: Record<VideoQuality, string> = { small: 'Small', balanced: 'Balanced', high: 'High' }

const screenFits: Record<ScreenFit, string> = { source: 'Original', fit: 'Fit', fill: 'Fill', stretch: 'Stretch' }

const screenHints: Record<ScreenFit, string> = {
  source: 'Keeps the size of the source video.',
  fit: 'The whole picture is visible, with black bars where the shape differs.',
  fill: 'Fills the screen and cuts off what sticks out.',
  stretch: 'Fills the screen by changing the shape of the picture.',
}

const loudnessHints: Record<Loudness, string> = {
  off: 'Volume stays as recorded.',
  online: 'For uploads: YouTube, social media.',
  broadcast: 'For TV and radio (EBU R128).',
}

export const en = {
  decimal: '.',
  units: { underSecond: '<1 s', second: 's', minute: 'min', hour: 'h' },
  app: { tagline: 'Video → audio / video', language: 'Language' },
  dialogs: { pickVideos: 'Choose videos', videoFilter: 'Video', pickFolder: 'Choose output folder' },
  kind: { title: 'Convert to', label: 'Output type', audio: 'Audio', video: 'Video' },
  folder: {
    hint: 'Existing files are never overwritten. Duplicate names get (1), (2), and so on.',
    same: 'Same as the original file',
    change: 'Change…',
    reset: 'Reset',
  },
  guide: {
    about: (name: string) => `About ${name}`,
    more: 'Read more',
    bestFor: 'Best for',
    queueEstimate: 'Estimate for this queue:',
  },
  audio: {
    formatTitle: 'Audio format',
    bitrateTitle: 'Bitrate',
    bitrateHint: '128 small · 192 balanced · 320 maximum',
    perMinute: 'Size per minute of audio (MB)',
    quality: 'Quality',
    depthTitle: 'Bit depth',
    depthHint: '16-bit plays everywhere · 24-bit for audio editing',
    ceiling:
      'Quality cannot exceed the audio in the source video (usually AAC 128–256 kbps). WAV and FLAC keep that quality without lowering it further; they do not add to it.',
    guide: audioGuide,
  },
  tracks: {
    title: 'Several audio tracks',
    mix: 'Mix',
    split: 'Separate',
    mixHint: 'Mixed into one stereo track. Two mono tracks become left and right.',
    splitAudioHint: 'One audio file per track.',
    splitVideoHint: 'The video keeps every chosen track.',
  },
  video: {
    formatTitle: 'Video format',
    groups: {
      share: 'For sharing · MP4',
      edit: 'For editing · MOV',
      screen: 'For event screens · MOV',
      asIs: 'As is · MP4',
    },
    formats: videoFormats,
    profileTitle: 'Profile',
    profileHint: 'Higher profiles keep more detail and make bigger files.',
    depthTitle: 'Bit depth',
    depthHint: '10-bit keeps smoother gradients from 10-bit cameras. Fewer devices play it.',
    doubleRate: 'Interlaced to 50p/60p',
    doubleRateHint: '1080i50 becomes 50p instead of 25p: smoother motion, bigger file.',
    gpu: 'Encode on the GPU',
    gpuHint: 'Much faster (NVENC, Quick Sync, AMF), slightly bigger files. Uses the CPU if it cannot.',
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
  screen: {
    title: 'Screen size',
    width: 'Width (px)',
    height: 'Height (px)',
    fits: screenFits,
    hints: screenHints,
  },
  loudness: { title: 'Volume', off: 'Keep', hints: loudnessHints },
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
    play: 'Play',
    reveal: 'Show in folder',
    outputs: (count: number) => `${count} files`,
    joined: (count: number) => `${count} camera parts joined`,
    separate: 'Undo join',
    trackFirst: (total: number) => `Audio: track 1 of ${total}`,
    trackSome: (list: string, total: number) => `Audio: track ${list} of ${total}`,
    trackAll: (total: number) => `Audio: all ${total} tracks`,
    trackName: (number: number) => `Track ${number}`,
    allTracks: 'All tracks',
    firstTrack: 'First track only',
    applyTracks: (total: number) => `Use for every file with ${total} tracks`,
  },
  warnings: {
    hdr: () => 'HDR becomes standard color (SDR)',
    bitDepth: (from: number, to: number) => `${from}-bit becomes ${to}-bit`,
    chroma: (from: string, to: string) => `Color detail ${from} becomes ${to}`,
    tracks: (count: number) => `${count} other audio ${count === 1 ? 'track is' : 'tracks are'} left out`,
    alpha: () => 'Transparency is not kept',
    audioAac: () => 'Audio becomes AAC',
    pcm16: () => 'Audio above 16-bit is saved as 16-bit',
  },
  status,
  actions: {
    openFolder: 'Open folder',
    cancel: 'Cancel',
    cancelling: 'Cancelling…',
    start: 'Start',
    again: (count: number) => `Convert again (${count})`,
    shortcutHint: 'Ctrl+Enter',
  },
  output: { saveTo: 'Save to', report: 'CSV report', reportHint: 'Writes a list of results to the output folder' },
  empty: {
    reading: 'Reading videos…',
    drop: 'Drop videos or folders here',
    many: 'Many at once is fine, including a whole camera card.',
    or: 'or',
    pick: 'Choose files…',
    accepted: 'Accepted video formats',
    moreFormats: (count: number) => `+${count} more`,
    fewerFormats: 'Show less',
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
    emptyFolder: 'No videos found in the folder.',
    truncated: (max: number) => `Only the first ${max} videos were added.`,
    joined: (files: number, recordings: number) =>
      `${files} camera parts joined into ${recordings} ${recordings === 1 ? 'recording' : 'recordings'}.`,
    report: (name: string) => `Report saved: ${name}`,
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
