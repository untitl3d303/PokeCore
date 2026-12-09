import type { Reader } from './gbaMaps'
import { DEFAULT_DOOR_TICKS, type DoorStep } from '@shared/doorAnim'

// Portes animées de la ROM. Table « DoorGraphics » (entrées de 12 octets, retrouvées par leur structure) :
//   u16 numéro de bloc, u8 son, u8 taille (0 = 16x16, 1 = 16x32), pointeur images, pointeur palettes (une par tuile).
// Images : 3 vues de la porte (entrouverte, mi-ouverte, ouverte) de 4 tuiles (taille 0) ou 8 tuiles (taille 1) chacune.
// Cadence : tableaux « DoorAnimFrame » (u8 durée en images, 0, s16 décalage des tuiles, -1 = bloc fermé) cherchés aussi par structure.

export interface DoorGfx {
  metatile: number
  sound: number
  size: 0 | 1
  tiles: Uint8Array // 3 vues d'affilée
  pals: number[] // numéro de palette de chaque tuile (4 ou 8)
}

export interface DoorData {
  gfx: DoorGfx[]
  open: DoorStep[]
  close: DoorStep[]
}

const cache = new WeakMap<Reader, DoorData | null>()

function entryOk(r: Reader, o: number): boolean {
  if (o + 12 > r.rom.length) return false
  if (!(r.u16(o) >= 0x10 && r.u16(o) < 0x400 && r.u8(o + 2) < 3 && r.u8(o + 3) < 2 && r.isPtr(r.u32(o + 4)) && r.isPtr(r.u32(o + 8)))) return false
  // la palette de chaque tuile : 8 octets, tous des numéros de palette (0 à 15)
  const p = r.off(r.u32(o + 8))
  for (let k = 0; k < 8; k++) if (r.u8(p + k) > 15) return false
  return (r.u32(o + 4) & 3) === 0
}

// La table est la plus longue suite d'entrées valides dont les images (3 vues) et palettes ont des octets plausibles.
function findGfxTable(r: Reader): number {
  let best = -1
  let bestN = 0
  for (let o = 0; o + 12 <= r.rom.length; o += 4) {
    if (!entryOk(r, o) || (o >= 12 && entryOk(r, o - 12))) continue
    let n = 0
    while (entryOk(r, o + n * 12)) n++
    if (n > bestN) {
      bestN = n
      best = o
    }
  }
  return bestN >= 8 ? best : -1
}

// Tableau de durées : suites de {durée 1..16, 0, décalage s16} terminées par 0 ; on garde celui qui contient « -1 » et les décalages 0 / 0x80 / 0x100.
function findSteps(r: Reader, size: 0 | 1, opening: boolean): DoorStep[] | null {
  const one = size === 0 ? 0x80 : 0x100
  const want = opening ? [-1, 0, one, 2 * one] : [2 * one, one, 0, -1]
  for (let o = 0; o + 20 <= r.rom.length; o += 2) {
    let n = 0
    const seq: DoorStep[] = []
    while (n < 6 && r.u8(o + n * 4) > 0 && r.u8(o + n * 4) <= 16 && r.u8(o + n * 4 + 1) === 0) {
      const off = (r.u16(o + n * 4 + 2) << 16) >> 16
      seq.push({ ticks: r.u8(o + n * 4), view: off === -1 ? -1 : off / one })
      n++
    }
    if (n === 4 && r.u32(o + 16) === 0 && seq.every((s, i) => s.view === want[i] / (want[i] < 0 ? 1 : one))) return seq
  }
  return null
}

export function extractDoors(r: Reader): DoorData | null {
  if (cache.has(r)) return cache.get(r) ?? null
  let res: DoorData | null = null
  const t = findGfxTable(r)
  if (t >= 0) {
    const gfx: DoorGfx[] = []
    for (let o = t; entryOk(r, o); o += 12) {
      const size = r.u8(o + 3) as 0 | 1
      const len = (size === 0 ? 0x80 : 0x100) * 3
      const tiles = r.rom.subarray(r.off(r.u32(o + 4)), r.off(r.u32(o + 4)) + len)
      const palOff = r.off(r.u32(o + 8))
      const pals: number[] = []
      for (let k = 0; k < (size === 0 ? 4 : 8); k++) pals.push(r.u8(palOff + k) & 15)
      gfx.push({ metatile: r.u16(o), sound: r.u8(o + 2), size, tiles, pals })
    }
    // cadence : même suite pour les deux tailles (repli : 4 images de 4 ticks, valeur du jeu d'origine)
    const open = findSteps(r, 0, true) ?? DEFAULT_DOOR_TICKS.open
    const close = findSteps(r, 0, false) ?? DEFAULT_DOOR_TICKS.close
    res = { gfx, open, close }
  }
  cache.set(r, res)
  return res
}
