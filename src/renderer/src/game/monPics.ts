import type { MonPic } from '@shared/animMons'

// Image d'un monstre (PNG 64x64 issue de la ROM) remise au format du jeu pour les animations :
// tuiles 8x8 en 4 bits + palette de 16 couleurs, et recoloriage quand le jeu change sa palette.

export interface MonImage {
  pic: MonPic
  idx: Uint8Array // numéro de couleur de chaque point (64x64)
  recolored: Map<string, string>
}

const SIZE = 64
const to5 = (v: number): number => Math.round((v * 31) / 255)
const to8 = (v: number): number => Math.round((v * 255) / 31)

function load(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const im = new Image()
    im.onload = () => resolve(im)
    im.onerror = () => resolve(null)
    im.src = src
  })
}

export async function loadMonImage(src: string | null): Promise<MonImage | null> {
  if (!src) return null
  const im = await load(src)
  if (!im || im.naturalWidth !== SIZE || im.naturalHeight !== SIZE) return null
  const c = document.createElement('canvas')
  c.width = SIZE
  c.height = SIZE
  const g = c.getContext('2d')
  if (!g) return null
  g.drawImage(im, 0, 0)
  const px = g.getImageData(0, 0, SIZE, SIZE).data
  const pal = [0]
  const idx = new Uint8Array(SIZE * SIZE)
  for (let i = 0; i < SIZE * SIZE; i++) {
    if (px[i * 4 + 3] < 128) continue
    const col = to5(px[i * 4]) | (to5(px[i * 4 + 1]) << 5) | (to5(px[i * 4 + 2]) << 10)
    let k = pal.indexOf(col, 1)
    if (k < 0) {
      if (pal.length >= 16) return null // plus de 15 couleurs : pas une image du jeu
      k = pal.push(col) - 1
    }
    idx[i] = k
  }
  while (pal.length < 16) pal.push(0)
  const tiles = new Uint8Array(0x800)
  for (let t = 0; t < 64; t++)
    for (let y = 0; y < 8; y++)
      for (let x = 0; x < 8; x += 2) {
        const o = ((t >> 3) * 8 + y) * SIZE + (t & 7) * 8 + x
        tiles[t * 32 + y * 4 + (x >> 1)] = idx[o] | (idx[o + 1] << 4)
      }
  return { pic: { tiles, pal }, idx, recolored: new Map() }
}

// Image recoloriée avec la palette affichée par le jeu (fondus de couleur, inversion...).
export function recolor(m: MonImage, pal: number[]): string {
  const key = pal.join(',')
  const hit = m.recolored.get(key)
  if (hit) return hit
  const c = document.createElement('canvas')
  c.width = SIZE
  c.height = SIZE
  const g = c.getContext('2d')
  if (!g) return ''
  const data = g.createImageData(SIZE, SIZE)
  for (let i = 0; i < SIZE * SIZE; i++) {
    const k = m.idx[i]
    if (!k) continue
    const col = pal[k] ?? 0
    data.data[i * 4] = to8(col & 31)
    data.data[i * 4 + 1] = to8((col >> 5) & 31)
    data.data[i * 4 + 2] = to8((col >> 10) & 31)
    data.data[i * 4 + 3] = 255
  }
  g.putImageData(data, 0, 0)
  const url = c.toDataURL()
  if (m.recolored.size > 64) m.recolored.clear()
  m.recolored.set(key, url)
  return url
}
