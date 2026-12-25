// Semua teks halaman. Bentuknya menjadi tipe `Content`, jadi bahasa lain wajib lengkap.
// Aturan penulisan: spesifik ke Reel, tanpa slogan kosong, tanpa angka yang tidak diukur.

export type SupportStatus = 'supported' | 'untested' | 'unsupported'

export const en = {
  meta: {
    title: 'Reel: convert MTS & MOV to MP4 or audio on Windows',
    description:
      'Free portable Windows app that converts MTS, MOV, MXF and other videos to MP4, or extracts their audio. Runs on your PC.',
    // Teks preview link: WhatsApp menyarankan sekitar 80 karakter.
    share: 'Free Windows app: camera videos to MP4 or audio. Runs on your own PC.',
    imageAlt: 'Reel: turn camera footage into MP4 or audio, with the app converting camera recordings',
  },
  nav: {
    label: 'Page sections',
    features: 'Features',
    formats: 'Formats',
    support: 'Support',
    faq: 'FAQ',
    language: 'Language',
    download: 'Download',
  },
  hero: {
    title: ['Turn camera footage', 'into MP4 or audio'],
    lead: 'Drop in MTS, MOV or MXF files. Reel fixes interlacing and washed-out iPhone HDR, then saves the result next to the original.',
    download: 'Download for Windows',
    how: 'See how it works',
    meta: ['Windows 11 and 10, 64-bit', 'Free'],
    tour: ['Drop videos', 'Pick a format', 'Convert', 'Done'],
    screenshotAlt: 'Reel converting camera recordings to MP4',
    formatsLabel: 'Formats Reel can read',
  },
  features: {
    title: ['Made for the files', 'your camera gives you'],
    lead: 'Graduations, family events, concerts and field recordings, without learning video settings.',
    audio: {
      title: 'Pull the audio out',
      body: 'Save a sermon, a concert or a lecture as MP3, M4A, WAV or FLAC.',
    },
    camera: {
      title: 'Camcorder files become MP4',
      body: 'MTS from a camcorder or MOV from an iPhone, made to play everywhere.',
      flow: [
        { title: 'Input', detail: '00012.MTS', tags: ['1080i', 'AC-3'] },
        { title: 'Fix', detail: 'Deinterlace and color', tags: ['H.264', 'AAC'] },
        { title: 'Check', detail: 'MP4 verified before saving', tags: [] as string[] },
      ],
    },
    queue: {
      title: 'A whole folder at once',
      body: 'Drop many files, watch progress and time left, cancel whenever you like.',
      done: 'Done',
      waiting: 'Waiting',
      files: ['Graduation 2026.MTS', 'Acoustic set.mov', 'Beach drone 4K.mp4', 'Mum’s birthday.avi'],
    },
    promises: [
      {
        title: 'Originals stay untouched',
        body: 'Nothing is overwritten. A result appears only after it passes a check.',
      },
      { title: 'Nothing is uploaded', body: 'FFmpeg runs on your own PC. No internet connection needed.' },
      { title: 'No installer', body: 'One exe file. Keep it on a flash drive if you like.' },
    ],
  },
  formats: {
    title: ['How big will', 'the file be?'],
    lead: 'Set the length of your recording. These are the same estimates the app shows before you press Start.',
    length: 'Length of the recording',
    presets: { song: 'A song', lecture: 'A lecture', event: 'An event' },
    audioTitle: 'Only the sound',
    videoTitle: '1080p video as MP4',
    audio: {
      mp3: 'Plays on everything',
      m4a: 'A bit clearer, for phones',
      flac: 'Lossless archive',
      wav: 'Editing and CDs',
    },
    video: {
      small: { name: 'H.264 Small', note: 'Easy to send' },
      balanced: { name: 'H.264 Balanced', note: 'Everyday use' },
      high: { name: 'H.264 High', note: 'For further editing' },
      h265: { name: 'H.265 Balanced', note: 'Smaller, encodes about 3× slower' },
    },
    copy: 'Copy mode keeps the original picture and size, and takes seconds instead of minutes.',
    rough: 'Video sizes are rough: motion and noise change them a lot.',
  },
  how: {
    title: 'Three steps',
    steps: [
      { title: 'Download and open', body: 'There is nothing to install.' },
      { title: 'Drop your videos', body: 'Then choose Audio or Video.' },
      { title: 'Press Start', body: 'Results are saved next to the originals, or in a folder you pick.' },
    ],
  },
  support: {
    title: 'What it runs on',
    systems: [
      {
        name: 'Windows 11, 64-bit',
        status: 'supported' as SupportStatus,
        state: 'Supported',
        detail: 'Built and tested here.',
      },
      {
        name: 'Windows 10, 64-bit (1803 or newer)',
        status: 'untested' as SupportStatus,
        state: 'Should work',
        detail: 'Not tested yet.',
      },
      {
        name: 'macOS, Linux, 32-bit Windows',
        status: 'unsupported' as SupportStatus,
        state: 'Not supported',
        detail: 'No builds for these.',
      },
    ],
    needs: [
      'WebView2, which ships with Windows 11 and Windows 10 1803 or newer.',
      'About 260 MB of disk: the exe, plus FFmpeg unpacked on first run.',
      'No admin rights and no internet connection.',
    ],
    gpu: {
      title: 'Graphics cards',
      body: 'Reel can encode H.264 and 8-bit H.265 on the graphics card. Without one, the processor does the work.',
      note: 'Tested with NVIDIA and Intel, not yet with AMD.',
    },
  },
  faq: {
    title: ['Questions'],
    command: 'Check the file in PowerShell',
    copy: 'Copy',
    copied: 'Copied',
    items: [
      {
        verdict: 'Yes.',
        question: 'Is it free?',
        answer: 'Free. The source is public; any project that reuses it must credit OSE.',
      },
      {
        verdict: 'No.',
        question: 'Do my videos leave my computer?',
        answer: 'Every conversion runs on your PC. It works with the network unplugged.',
      },
      {
        verdict: 'Unsigned.',
        question: 'Why does Windows warn me when I open it?',
        /** Jawaban ini disertai perintah cek SHA-256. */
        verify: true,
        answer:
          'The exe is not code-signed yet, so SmartScreen may warn you. Download only from the official release page and compare the SHA-256 in the release notes.',
      },
      { verdict: 'No.', question: 'Can it turn audio into video?', answer: 'Reel turns video into audio or MP4.' },
    ],
  },
  cta: { title: 'Your recordings stay on your PC', lead: 'One file. Download it, open it, drop your videos.' },
  footer: { license: 'Reuse of the code requires credit to OSE.', uses: 'Uses', source: 'Source code' },
}

export type Content = typeof en
