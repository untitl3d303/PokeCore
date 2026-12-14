import { decompressLz77 } from '@shared/lz77'
import { KANTO_LAYOUT, type RegionMapInfo, type RegionPage } from '@shared/townMap'
import { lzSize } from './gbaBattle'
import { engineOf, type Reader } from './gbaMaps'
import { encodePngRgba } from './pngRgba'
import { extractHoennMap } from './gbaTownMapEm'

// Carte de la région (écran « Carte » de la ROM) :
// - grille des lieux : 22x15 octets par couche (n° de lieu par case de 8x8 px, ou « aucun »),
//   couche 0 = villes et routes, couche 1 = grottes et bâtiments ; repérée par sa forme (Bourg Palette dedans).
//   Les grilles des Îles Sevii 1-2-3, 4-5 et 6-7 suivent celle de Kanto (même forme, lieux des îles).
// - le code qui lit cette grille a, dans ses réserves de constantes, les pointeurs vers les images :
//   tuiles LZ77 0x2800 (320 tuiles 4 bits), plans LZ77 0x4B0 (30x20, écran GBA) de Kanto puis des îles = les 4 premiers
//   après les tuiles, palette brute = pointeur juste avant les tuiles (5 palettes), icône grotte = LZ77 0x40 (2 tuiles) + sa palette.
// Émeraude : voir gbaTownMapEm.ts.

// Grille valide : que des lieux >= `first` et <= `none`, quelques cases vides. Carte principale (`need` donné) :
// le village de départ sur une seule case et au moins 30 lieux différents.
function gridOk(rom: Buffer, o: number, size: number, first: number, none: number, need?: number): boolean {
  let empty = 0
  let has = 0
  const seen = new Set<number>()
  for (let i = 0; i < size; i++) {
    const v = rom[o + i]
    if (v === none) empty++
    else if (v < first || v > none) return false
    else {
      if (v === need) has++
      seen.add(v)
    }
  }
  return (need === undefined || (has === 1 && seen.size >= 30)) && empty > 100 && empty < size - 10
}

// Grille de la carte principale (celle qui contient le village de départ `pallet`) et les cartes qui la suivent.
export function findRegionGrid(r: Reader, pallet: number, width = 22, height = 15, layers = 2): { off: number; none: number; pages: number } | null {
  const rom = r.rom
  const layer = width * height
  const size = layer * layers
  // octets sans alignement (Émeraude : grille à une adresse impaire) ; « aucun » = dernier n° de lieu, après 40 lieux au moins
  for (let o = 0; o + size <= rom.length; o++) {
    const none = rom[o]
    if (none <= pallet + 40 || !gridOk(rom, o, layer, pallet, none, pallet)) continue
    if (layers > 1 && rom.subarray(o + layer, o + size).some((v) => v !== none && (v < pallet || v > none))) continue
    if (firstRef(r, 0x08000000 + o) < 0) continue // la vraie grille est citée par le code
    let pages = 1
    while (pages < 4 && o + (pages + 1) * size <= rom.length && rom[o + pages * size] === none && gridOk(rom, o + pages * size, layer, pallet, none)) pages++
    return { off: o, none, pages }
  }
  return null
}

function ptrWords(r: Reader, lo: number, hi: number): { at: number; to: number }[] {
  const out: { at: number; to: number }[] = []
  for (let o = Math.max(0, lo & ~3); o + 4 <= Math.min(hi, r.rom.length); o += 4) {
    const v = r.u32(o)
    if (r.isPtr(v)) out.push({ at: o, to: r.off(v) })
  }
  return out
}

export function isPalette(r: Reader, o: number, n: number): boolean {
  for (let i = 0; i < n; i++) if (r.u16(o + i * 2) & 0x8000) return false
  return true
}

export function rgb(c: number): [number, number, number] {
  return [Math.round(((c & 31) * 255) / 31), Math.round((((c >> 5) & 31) * 255) / 31), Math.round((((c >> 10) & 31) * 255) / 31)]
}

// Pointeur `ptr` cité dans la ROM (mot aligné) : position du premier mot, ou -1.
export function firstRef(r: Reader, ptr: number): number {
  for (let o = 0; o + 4 <= r.rom.length; o += 4) if (r.u32(o) === ptr) return o
  return -1
}

export interface RegionMapFiles {
  pngs: Buffer[] // 240x160 par carte (Kanto, puis les îles)
  icon: Buffer | null // carré bleu des grottes (8x8)
  info: RegionMapInfo
}

export function extractRegionMap(r: Reader, pallet: number): RegionMapFiles | null {
  if (engineOf(r) === 'emerald') return extractHoennMap(r, pallet)
  const L = KANTO_LAYOUT
  const grid = findRegionGrid(r, pallet, L.width, L.height, 2)
  if (!grid) return null
  const ref = firstRef(r, 0x08000000 + grid.off)
  if (ref < 0) return null
  const words = ptrWords(r, ref - 0x6000, ref + 0x2000)
  const tilesIdx = words.findIndex((w) => lzSize(r, 0x08000000 + w.to) === 0x2800)
  if (tilesIdx < 0) return null
  const tilesW = words[tilesIdx]
  const mapWs = words.filter((w) => w.at > tilesW.at && w.at < tilesW.at + 0x80 && lzSize(r, 0x08000000 + w.to) === 0x4b0).slice(0, grid.pages)
  // palette : LoadPalette(pal, 0, 0xA0) = « ldr r0,=pal ; mov r1,#0 ; mov r2,#0xA0 ; bl »
  let palW: { to: number } | null = null
  for (let o = Math.max(0, tilesW.at - 0x200) & ~1; o < tilesW.at && !palW; o += 2) {
    if ((r.u16(o) & 0xff00) !== 0x4800 || r.u16(o + 2) !== 0x2100 || r.u16(o + 4) !== 0x22a0) continue
    const v = r.u32(((o + 4) & ~3) + (r.u16(o) & 0xff) * 4)
    if (r.isPtr(v) && isPalette(r, r.off(v), 80)) palW = { to: r.off(v) }
  }
  if (mapWs.length === 0 || !palW) return null
  const tiles = decompressLz77(r.rom, tilesW.to)
  const pal: number[] = []
  for (let i = 0; i < 80; i++) pal.push(r.u16(palW.to + i * 2))
  const pngs = mapWs.map((w) => drawTextMap(decompressLz77(r.rom, w.to), tiles, pal))
  // icône des grottes : 2e tuile d'un petit bloc LZ77 de 0x40 octets ; palette = 1er pointeur brut qui suit
  let icon: Buffer | null = null
  const iconIdx = words.findIndex((w) => w.at > ref && lzSize(r, 0x08000000 + w.to) === 0x40)
  if (iconIdx >= 0) {
    const ipal = words.slice(iconIdx + 1).find((w) => r.u8(w.to) !== 0x10 && isPalette(r, w.to, 16) && r.u16(w.to + 2) !== 0)
    if (ipal) {
      const it = decompressLz77(r.rom, words[iconIdx].to)
      const px = Buffer.alloc(8 * 8 * 4)
      for (let i = 0; i < 64; i++) {
        const b = it[32 + (i >> 3) * 4 + ((i & 7) >> 1)]
        const ci = i & 1 ? b >> 4 : b & 15
        if (ci === 0) continue
        const [cr, cg, cb] = rgb(r.u16(ipal.to + ci * 2))
        px[i * 4] = cr
        px[i * 4 + 1] = cg
        px[i * 4 + 2] = cb
        px[i * 4 + 3] = 255
      }
      icon = encodePngRgba(8, 8, px)
    }
  }
  const layer = L.width * L.height
  const pages: RegionPage[] = mapWs.map((_, k) => {
    const o = grid.off + k * layer * 2
    return { grid: [...r.rom.subarray(o, o + layer)], dungeons: [...r.rom.subarray(o + layer, o + layer * 2)] }
  })
  return { pngs, icon, info: { pages, none: grid.none, width: L.width, height: L.height, origin: L.origin, crop: L.crop } }
}

// Plan texte 30x20 (entrées 16 bits : tuile, retournements, palette) avec tuiles 4 bits -> PNG 240x160.
function drawTextMap(map: Uint8Array, tiles: Uint8Array, pal: number[]): Buffer {
  const W = 240
  const H = 160
  const rgba = Buffer.alloc(W * H * 4)
  for (let ty = 0; ty < 20; ty++) {
    for (let tx = 0; tx < 30; tx++) {
      const e = map[(ty * 30 + tx) * 2] | (map[(ty * 30 + tx) * 2 + 1] << 8)
      const t = e & 0x3ff
      const p = (e >> 12) & 15
      for (let y = 0; y < 8; y++) {
        for (let x = 0; x < 8; x++) {
          const sx = e & 0x400 ? 7 - x : x
          const sy = e & 0x800 ? 7 - y : y
          const b = tiles[t * 32 + sy * 4 + (sx >> 1)] ?? 0
          const ci = sx & 1 ? b >> 4 : b & 15
          const [cr, cg, cb] = rgb(pal[p * 16 + ci] ?? 0)
          const i = ((ty * 8 + y) * W + tx * 8 + x) * 4
          rgba[i] = cr
          rgba[i + 1] = cg
          rgba[i + 2] = cb
          rgba[i + 3] = 255
        }
      }
    }
  }
  return encodePngRgba(W, H, rgba)
}

