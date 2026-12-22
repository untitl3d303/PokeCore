// Diplôme (Rouge Feu / Vert Feuille) : image et textes retrouvés depuis le special ShowDiploma (table gSpecials).
// Le special passe l'écran du diplôme à la boucle principale ; la grappe de code de cet écran cite les tuiles et
// la carte de tuiles (compressées), la palette (2 x 16 couleurs) et, dans la fonction d'affichage, les 5 textes.
import { codeCluster } from '@shared/romCluster'
import { decompressLz77 } from '@shared/lz77'
import { SHOW_DIPLOMA, type DiplomaData } from '@shared/kantoSpecials'
import { engineOf, type Reader } from './gbaMaps'
import { specialFunc } from './romSpecialScan'
import { decode } from './gbaText'
import { encodePng } from './png'

const BASE = 0x08000000

// ldr r<reg>, [pc, #n] : registre et valeur lue
function ldr(r: Reader, o: number): { reg: number; value: number } | null {
  const h = r.u16(o)
  if ((h & 0xf800) !== 0x4800) return null
  return { reg: (h >> 8) & 7, value: r.u32(((o + 4) & ~3) + (h & 255) * 4) }
}
const inRom = (r: Reader, v: number): boolean => v >= BASE && v < BASE + r.rom.length

// Texte à trous du jeu : F7 n = trou n (0 = nom du joueur, 1 = région), rendu en {0} / {1}.
function template(r: Reader, at: number): string | null {
  const bytes: number[] = []
  for (let i = 0; i < 300 && r.u8(at + i) !== 0xff; i++) bytes.push(r.u8(at + i))
  // un « A » de chaque côté (0xBB) : le décodeur ne rogne alors ni les espaces ni les sauts de ligne
  const part = (b: number[]): string | null => {
    const padded = [0xbb, ...b, 0xbb]
    return decode({ ...r, u8: (i: number) => padded[i] ?? 0xff }, 0, true)?.slice(1, -1) ?? null
  }
  let out = ''
  let from = 0
  let hole = ''
  for (let i = 0; i <= bytes.length; i++) {
    if (i < bytes.length && bytes[i] !== 0xf7) continue
    const text = part(bytes.slice(from, i))
    if (text === null) return null
    out += hole + text
    hole = `{${bytes[i + 1]}}`
    i++
    from = i + 1
  }
  return out
}

export function extractDiploma(r: Reader): DiplomaData | null {
  const fn = engineOf(r) === 'firered' ? specialFunc(r, SHOW_DIPLOMA) : null
  if (fn === null) return null
  let screen = 0
  for (let o = fn; o < fn + 24 && !screen; o += 2) {
    const l = ldr(r, o)
    if (l && l.value & 1 && inRom(r, l.value)) screen = l.value
  }
  if (!screen) return null
  const cluster = codeCluster(r.rom, screen)
  let tiles: Uint8Array | null = null
  let map: Uint8Array | null = null
  for (const d of cluster.data) {
    const o = d - BASE
    if (r.u8(o) !== 0x10) continue
    try {
      const out = decompressLz77(r.rom, o)
      if (out.length === 0x1000 && !map) map = out
      else if (out.length >= 0x1000 && out.length % 32 === 0) tiles = out
    } catch {
      // pas une image compressée
    }
  }
  let pal = -1
  let texts: (string | null)[] = []
  for (const f of cluster.funcs) {
    const start = f - BASE
    const found: number[] = []
    for (let o = start, k = 0; k < 0x100; k++, o += 2) {
      if (k > 0 && (r.u16(o) & 0xff00) === 0xb500) break
      const l = ldr(r, o)
      if (l && l.reg < 2 && inRom(r, l.value)) found.push(l.value - BASE)
      if (l && l.reg === 0 && inRom(r, l.value) && r.u16(o + 2) === 0x2100 && r.u16(o + 4) === 0x2240) pal = l.value - BASE // LoadPalette(pal, 0, 64)
    }
    if (found.length >= 5 && texts.length === 0) texts = found.slice(0, 5).map((a) => template(r, a))
  }
  if (!tiles || !map || pal < 0 || texts.length < 5 || texts.some((t) => t === null)) return null
  const colors = Array.from({ length: 32 }, (_, i) => r.u16(pal + i * 2))
  const [national, kanto, player, document, studio] = texts as string[]
  return {
    kanto: draw(tiles, map, colors, 0).toString('base64'),
    national: draw(tiles, map, colors, 0x800).toString('base64'),
    fanfare: diplomaFanfare(r, cluster.funcs),
    texts: { national, kanto, player, document, studio }
  }
}

// « mov r0, #n ; bl » vers la fonction qui joue la fanfare n : sa table (chanson 16 bits, durée 16 bits) est le
// pointeur qu'elle charge ; l'écran du diplôme en joue une à la fin de son fondu.
function diplomaFanfare(r: Reader, funcs: Iterable<number>): number | undefined {
  for (const f of funcs) {
    const start = (f & ~1) - BASE
    for (let o = start, k = 0; k < 0x100; k++, o += 2) {
      if (k > 0 && (r.u16(o) & 0xff00) === 0xb500) break
      const h = r.u16(o)
      const a = r.u16(o + 2)
      const b = r.u16(o + 4)
      if ((h & 0xff00) !== 0x2000 || (a & 0xf800) !== 0xf000 || (b & 0xf800) !== 0xf800) continue
      const to = o + 6 + (a & 0x400 ? (a & 0x7ff) - 0x800 : a & 0x7ff) * 4096 + (b & 0x7ff) * 2
      const song = fanfareSong(r, to, h & 255)
      if (song !== null) return song
    }
  }
  return undefined
}

function fanfareSong(r: Reader, fn: number, n: number): number | null {
  if (n > 16 || fn < 0 || fn >= r.rom.length - 0x60) return null
  for (let o = fn; o < fn + 0x50; o += 2) {
    const l = ldr(r, o)
    if (!l || !inRom(r, l.value)) continue
    const at = l.value - BASE
    const entries = Array.from({ length: 10 }, (_, i) => ({ song: r.u16(at + i * 4), time: r.u16(at + i * 4 + 2) }))
    if (entries.every((e) => e.song > 200 && e.song < 400 && e.time >= 30 && e.time < 1000)) return entries[n]?.song ?? r.u16(at + n * 4)
  }
  return null
}

// Écran de 240 x 160 pris dans un des deux blocs de 32 x 32 tuiles de la carte de tuiles.
function draw(tiles: Uint8Array, map: Uint8Array, colors: number[], base: number): Buffer {
  const rgb = Buffer.alloc(240 * 160 * 3)
  const put = (x: number, y: number, c: number): void => {
    const i = (y * 240 + x) * 3
    rgb[i] = Math.round(((c & 31) * 255) / 31)
    rgb[i + 1] = Math.round((((c >> 5) & 31) * 255) / 31)
    rgb[i + 2] = Math.round((((c >> 10) & 31) * 255) / 31)
  }
  for (let y = 0; y < 160; y++)
    for (let x = 0; x < 240; x++) {
      const at = base + ((y >> 3) * 32 + (x >> 3)) * 2
      const e = map[at] | (map[at + 1] << 8)
      const px = e & 0x400 ? 7 - (x & 7) : x & 7
      const py = e & 0x800 ? 7 - (y & 7) : y & 7
      const byte = tiles[(e & 0x3ff) * 32 + py * 4 + (px >> 1)] ?? 0
      const ci = px & 1 ? byte >> 4 : byte & 15
      put(x, y, colors[ci === 0 ? 0 : ((e >> 12) & 1) * 16 + ci])
    }
  return encodePng(240, 160, rgb)
}
