import type { Content } from './en'

export const id: Content = {
  meta: {
    title: 'Reel: ubah MTS & MOV ke MP4 atau audio di Windows',
    description:
      'Aplikasi Windows portable gratis untuk mengubah MTS, MOV, MXF, dan video lain jadi MP4, atau mengambil audionya. Diproses di komputermu.',
    // Teks preview link: WhatsApp menyarankan sekitar 80 karakter.
    share: 'Aplikasi Windows gratis: video kamera jadi MP4 atau audio, di PC sendiri.',
    imageAlt: 'Reel: ubah rekaman kamera menjadi MP4 atau audio, dengan aplikasi yang sedang mengonversi',
  },
  nav: {
    label: 'Bagian halaman',
    features: 'Fitur',
    formats: 'Format',
    support: 'Dukungan',
    faq: 'FAQ',
    language: 'Bahasa',
    download: 'Unduh',
  },
  hero: {
    title: ['Ubah rekaman kamera', 'jadi MP4 atau audio'],
    lead: 'Masukkan file MTS, MOV, atau MXF. Reel merapikan gambar bergaris dan HDR iPhone yang pucat, lalu menyimpan hasilnya di samping file asli.',
    download: 'Unduh untuk Windows',
    how: 'Lihat cara pakai',
    meta: ['Windows 11 dan 10, 64-bit', 'Gratis'],
    tour: ['Seret video', 'Pilih format', 'Konversi', 'Selesai'],
    screenshotAlt: 'Reel sedang mengubah rekaman kamera menjadi MP4',
    formatsLabel: 'Format yang bisa dibaca Reel',
  },
  features: {
    title: ['Dibuat untuk file', 'dari kameramu'],
    lead: 'Wisuda, acara keluarga, konser, dan liputan, tanpa perlu belajar pengaturan video.',
    audio: {
      title: 'Ambil audionya',
      body: 'Simpan ceramah, konser, atau kuliah sebagai MP3, M4A, WAV, atau FLAC.',
    },
    camera: {
      title: 'File camcorder jadi MP4',
      body: 'MTS dari camcorder atau MOV dari iPhone, dibuat bisa diputar di mana saja.',
      flow: [
        { title: 'Masukan', detail: '00012.MTS', tags: ['1080i', 'AC-3'] },
        { title: 'Rapikan', detail: 'Deinterlace dan warna', tags: ['H.264', 'AAC'] },
        { title: 'Periksa', detail: 'MP4 diuji sebelum disimpan', tags: [] },
      ],
    },
    queue: {
      title: 'Satu folder sekaligus',
      body: 'Seret banyak file, lihat progress dan sisa waktu, batalkan kapan saja.',
      done: 'Selesai',
      waiting: 'Menunggu',
      files: ['Wisuda Kampus 2026.MTS', 'Konser Akustik.mov', 'Drone Pantai 4K.mp4', 'Ulang Tahun Ibu.avi'],
    },
    promises: [
      {
        title: 'File asli tidak disentuh',
        body: 'Tidak ada yang ditimpa. Hasil baru muncul setelah lolos pemeriksaan.',
      },
      { title: 'Tidak ada upload', body: 'FFmpeg berjalan di komputermu sendiri. Tidak perlu internet.' },
      { title: 'Tanpa installer', body: 'Satu file exe. Boleh disimpan di flashdisk.' },
    ],
  },
  formats: {
    title: ['Seberapa besar', 'hasilnya nanti?'],
    lead: 'Atur panjang rekamanmu. Perkiraannya sama dengan yang ditampilkan aplikasi sebelum kamu menekan Mulai.',
    length: 'Panjang rekaman',
    presets: { song: 'Satu lagu', lecture: 'Satu kuliah', event: 'Satu acara' },
    audioTitle: 'Suaranya saja',
    videoTitle: 'Video 1080p jadi MP4',
    audio: {
      mp3: 'Bisa diputar di mana saja',
      m4a: 'Sedikit lebih jernih, untuk HP',
      flac: 'Arsip lossless',
      wav: 'Editing dan CD',
    },
    video: {
      small: { name: 'H.264 Kecil', note: 'Mudah dikirim' },
      balanced: { name: 'H.264 Seimbang', note: 'Pemakaian harian' },
      high: { name: 'H.264 Tinggi', note: 'Untuk diedit lagi' },
      h265: { name: 'H.265 Seimbang', note: 'Lebih kecil, encode ±3× lebih lama' },
    },
    copy: 'Mode Salin menjaga gambar dan ukuran asli, selesai dalam hitungan detik, bukan menit.',
    rough: 'Ukuran video hanya perkiraan kasar: gerakan dan noise sangat berpengaruh.',
  },
  how: {
    title: 'Tiga langkah',
    steps: [
      { title: 'Unduh dan buka', body: 'Tidak ada yang perlu diinstal.' },
      { title: 'Seret videomu', body: 'Lalu pilih Audio atau Video.' },
      { title: 'Klik Mulai', body: 'Hasil disimpan di samping file asli, atau di folder pilihanmu.' },
    ],
  },
  support: {
    title: 'Bisa jalan di mana',
    systems: [
      { name: 'Windows 11, 64-bit', status: 'supported', state: 'Didukung', detail: 'Dibuat dan diuji di sini.' },
      {
        name: 'Windows 10, 64-bit (1803 ke atas)',
        status: 'untested',
        state: 'Seharusnya jalan',
        detail: 'Belum diuji.',
      },
      {
        name: 'macOS, Linux, Windows 32-bit',
        status: 'unsupported',
        state: 'Tidak didukung',
        detail: 'Tidak ada build-nya.',
      },
    ],
    needs: [
      'WebView2, sudah bawaan Windows 11 dan Windows 10 1803 ke atas.',
      'Ruang disk ±260 MB: exe, ditambah FFmpeg yang diekstrak saat pertama dibuka.',
      'Tidak perlu hak admin dan tidak perlu internet.',
    ],
    gpu: {
      title: 'Kartu grafis',
      body: 'Reel bisa meng-encode H.264 dan H.265 8-bit di kartu grafis. Kalau tidak ada, prosesor yang mengerjakan.',
      note: 'Diuji dengan NVIDIA dan Intel, AMD belum.',
    },
  },
  faq: {
    title: ['Pertanyaan'],
    command: 'Cek file di PowerShell',
    copy: 'Salin',
    copied: 'Tersalin',
    items: [
      {
        verdict: 'Ya.',
        question: 'Apakah gratis?',
        answer: 'Gratis. Kode sumbernya terbuka; proyek apa pun yang memakainya wajib mencantumkan kredit OSE.',
      },
      {
        verdict: 'Tidak.',
        question: 'Apakah video saya keluar dari komputer?',
        answer: 'Semua konversi berjalan di komputermu. Tetap jalan walau internet dicabut.',
      },
      {
        verdict: 'Belum ditandatangani.',
        question: 'Kenapa Windows memberi peringatan saat dibuka?',
        verify: true,
        answer:
          'Exe belum ditandatangani secara digital, jadi SmartScreen bisa memperingatkan. Unduh hanya dari halaman rilis resmi dan cocokkan SHA-256 di catatan rilis.',
      },
      {
        verdict: 'Tidak.',
        question: 'Bisakah audio dijadikan video?',
        answer: 'Reel mengubah video jadi audio atau MP4.',
      },
    ],
  },
  cta: { title: 'Rekamanmu tetap di komputermu', lead: 'Satu file. Unduh, buka, lalu seret videomu.' },
  footer: { license: 'Memakai kodenya wajib mencantumkan kredit OSE.', uses: 'Memakai', source: 'Kode sumber' },
}
