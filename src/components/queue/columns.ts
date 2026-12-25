/** Lebar kolom tabel antrian (File, Durasi, Hasil, Status, hapus); dipakai bersama header dan baris. */
export const QUEUE_GRID =
  'grid grid-cols-[minmax(0,1fr)_7.5rem_5rem_1.5rem] gap-x-3 px-4 lg:grid-cols-[minmax(0,1fr)_4rem_7.5rem_5.5rem_1.5rem]'

/** Di jendela sempit kolom durasi pindah ke baris info, agar nama file tetap terbaca. */
export const DURATION_CELL = 'hidden lg:block'

/** Di layar lebar (2K/4K) isi tabel tidak diregangkan, supaya nama dan statusnya tetap berdekatan. */
export const QUEUE_WIDTH = 'mx-auto w-full max-w-7xl'
