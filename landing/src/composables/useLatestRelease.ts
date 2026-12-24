import { onMounted, readonly, ref } from 'vue'
import { RELEASES_URL, REPO } from '@/config'

interface Release {
  version: string | null
  /** Ukuran exe dalam MB 1024×1024, sama dengan yang tampil di GitHub dan Windows; null jika belum diketahui. */
  sizeMb: number | null
  url: string
}

interface GithubRelease {
  tag_name: string
  assets: { name: string; size: number; browser_download_url: string }[]
}

const release = ref<Release>({ version: null, sizeMb: null, url: RELEASES_URL })
let request: Promise<void> | null = null

async function load(): Promise<void> {
  const response = await fetch(`https://api.github.com/repos/${REPO}/releases/latest`, {
    headers: { Accept: 'application/vnd.github+json' },
  })
  // Batas permintaan API tanpa login bisa habis; tombol tetap menuju halaman rilis.
  if (!response.ok) return
  const data = (await response.json()) as GithubRelease
  const exe = data.assets.find((asset) => asset.name.endsWith('.exe'))
  release.value = {
    version: data.tag_name,
    sizeMb: exe ? exe.size / 1024 ** 2 : null,
    url: exe?.browser_download_url ?? RELEASES_URL,
  }
}

/** Rilis terbaru dari GitHub. Semua pemakai berbagi satu permintaan. */
export function useLatestRelease() {
  onMounted(() => {
    if (!request) request = load().catch(() => {})
  })
  return readonly(release)
}
