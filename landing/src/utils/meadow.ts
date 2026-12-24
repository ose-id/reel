// Bentuk padang rumput (murni, tanpa WebGL): bukit dan helai, dihasilkan dari benih tetap.

export type MeadowLayer = 'back' | 'front'

/** Angka per helai: x, y, panjang, condong, r, g, b, lebar, fase, awal, akhir. */
export const BLADE_STRIDE = 11

export interface HillGeometry {
  /** Tanah sebagai triangle strip: x, y, r, g, b. */
  ground: Float32Array
  blades: Float32Array
}

interface Hill {
  /** Tinggi punggung bukit sebagai bagian dari tinggi kanvas (0 = paling atas). */
  ridge: number
  amplitude: number
  waves: number
  phase: number
  /** Panjang helai rumput dalam px. */
  blade: number
  /** Warna tanah di punggung dan di dasar. */
  ground: [string, string]
  /** Warna helai dari yang paling terang (atas) ke paling gelap (bawah). */
  shades: string[]
  /** Peluang sebuah helai di dekat punggung punya bunga biji. */
  seeds: number
}

const HILLS: Record<MeadowLayer, Hill[]> = {
  back: [
    {
      ridge: 0.16,
      amplitude: 0.09,
      waves: 1.1,
      phase: 0.4,
      blade: 14,
      ground: ['#b4cf6a', '#4f8a22'],
      shades: ['#e3ee9c', '#b7d565', '#8ab93f', '#63992b'],
      seeds: 0.09,
    },
    {
      ridge: 0.42,
      amplitude: 0.11,
      waves: 0.9,
      phase: 3.5,
      blade: 20,
      ground: ['#8fbb3a', '#2f6d17'],
      shades: ['#d2e876', '#99c63c', '#62a022', '#3d7c18'],
      seeds: 0.07,
    },
  ],
  front: [
    {
      ridge: 0.32,
      amplitude: 0.12,
      waves: 1.2,
      phase: 2.1,
      blade: 28,
      ground: ['#6ea524', '#1d520d'],
      shades: ['#c6e55a', '#7fb52a', '#4a8a18', '#2a6410'],
      seeds: 0.06,
    },
    {
      ridge: 0.65,
      amplitude: 0.08,
      waves: 1.0,
      phase: 5.2,
      blade: 34,
      ground: ['#3f7d16', '#0f2e07'],
      shades: ['#8fc234', '#4c8a19', '#2a610f', '#173f09'],
      seeds: 0.025,
    },
  ],
}

const SEED_COLORS = ['#f6e3ef', '#e9b9dc', '#f7f3d0']
/** Helai per px persegi. */
const DENSITY = 0.024

/** Acak berbenih (mulberry32): hasil sama setiap kali dibuat ulang. */
function seededRandom(seed: number): () => number {
  let state = seed
  return () => {
    state = (state + 0x6d2b79f5) | 0
    let value = Math.imul(state ^ (state >>> 15), 1 | state)
    value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296
  }
}

function rgb(hex: string): [number, number, number] {
  const value = Number.parseInt(hex.slice(1), 16)
  return [(value >> 16) / 255, ((value >> 8) & 255) / 255, (value & 255) / 255]
}

function buildHill(width: number, height: number, hill: Hill, seed: number): HillGeometry {
  const random = seededRandom(seed)
  const ridgeAt = (x: number) => {
    const angle = (x / width) * Math.PI * 2 * hill.waves + hill.phase
    return height * (hill.ridge + hill.amplitude * (Math.sin(angle) + 0.35 * Math.sin(angle * 2.3)))
  }

  const ground: number[] = []
  const [top, bottom] = [rgb(hill.ground[0]), rgb(hill.ground[1])]
  for (let x = 0; x <= width + 8; x += 8) ground.push(x, ridgeAt(x), ...top, x, height, ...bottom)

  // Dikelompokkan per warna: yang terang digambar dulu, yang gelap menimpanya.
  const shades: number[][] = hill.shades.map(() => [])
  const seeds: number[] = []
  const depth = height * (1 - hill.ridge)
  const count = Math.round(width * depth * DENSITY)
  const edge = Math.round(width / 2)

  for (let index = 0; index < count + edge; index++) {
    const x = random() * width
    // Indeks di luar `count` diletakkan tepat di punggung supaya siluetnya berbulu.
    const down = index < count ? random() ** 1.3 : 0
    const y = ridgeAt(x) + down * depth + 3
    const length = hill.blade * (0.55 + random() * 0.9)
    const lean = length * (0.15 + 0.3 * Math.sin(x / 90 + hill.phase) + (random() - 0.5) * 0.5)
    const shade = Math.min(hill.shades.length - 1, Math.floor((down * 1.7 + random() * 0.35) * hill.shades.length))
    const phase = random() * Math.PI * 2
    shades[shade]?.push(x, y, length, lean, ...rgb(hill.shades[shade] ?? hill.ground[0]), 2.4, phase, 0, 1)

    // Bunga biji menumpang di ujung helai (awal 1, akhir 1.22) supaya bergerak bersamanya.
    if (down < 0.3 && random() < hill.seeds) {
      const color = SEED_COLORS[Math.floor(random() * SEED_COLORS.length)] ?? '#ffffff'
      seeds.push(x, y, length, lean, ...rgb(color), 2.8, phase, 1, 1.22)
    }
  }

  return { ground: new Float32Array(ground), blades: new Float32Array([...shades.flat(), ...seeds]) }
}

export function buildMeadow(width: number, height: number, layer: MeadowLayer): HillGeometry[] {
  const base = layer === 'back' ? 11 : 97
  return HILLS[layer].map((hill, index) => buildHill(width, height, hill, base + index))
}
