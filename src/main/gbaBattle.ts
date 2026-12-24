import { decompressLz77 } from '@shared/lz77'
import type { Reader } from './gbaMaps'
import { findDexOrder } from './gbaDexOrder'
import { internalOf, nationalOf } from '@shared/dexOrder'
import { UNOWN_LETTERS, UNOWN_NUM } from '@shared/unown'
import { unownSpecies } from './gbaUnown'
import { encodePngRgba } from './pngRgba'

export interface Seg {
  start: number
  len: number
}

export interface BattleFile {
  name: string
  data: Buffer
}

export interface BattleGfx {
  count: number
  files: BattleFile[]
}

export function lzSize(r: Reader, v: number): number {
  if (!r.isPtr(v)) return -1
  const o = r.off(v)
  if (r.u8(o) !== 0x10) return -1
  return r.u8(o + 1) | (r.u8(o + 2) << 8) | (r.u8(o + 3) << 16)
}

export function findRuns(r: Reader, step: number, isValid: (p: number) => boolean, minLen: number): Seg[] {
  const runs: Seg[] = []
  let pos = 0
  while (pos + step <= r.rom.length) {
    let n = 0
    while (isValid(pos + n * step)) n++
    if (n >= minLen) runs.push({ start: pos, len: n })
    pos += n > 0 ? n * step : 4
  }
  return runs
}

// Coupe une table quand l'étiquette redescend (ou saute, si `onJump`) :
// palettes normales (étiquettes 0..N-1) et Shiny (étiquettes décalées) se suivent.
function splitByTag(r: Reader, run: Seg, onJump = false): Seg[] {
  const segs: Seg[] = []
  let start = run.start
  let prev = -1
  for (let k = 0; k < run.len; k++) {
    const tag = r.u16(run.start + k * 8 + 4)
    if (k > 0 && (tag < prev || (onJump && tag > prev + 1))) {
      segs.push({ start, len: (run.start + k * 8 - start) / 8 })
      start = run.start + k * 8
    }
    prev = tag
  }
  segs.push({ start, len: (run.start + run.len * 8 - start) / 8 })
  return segs
}

export function findTables(r: Reader): { pics: Seg[]; pals: Seg[] } {
  // Morphéo (interne 385) : ses 4 formes dans une seule image (0x2000 octets) ; seule la 1re sert.
  const isPic = (p: number): boolean => {
    const n = lzSize(r, r.u32(p))
    return n >= 0x800 && n <= 0x2000 && n % 0x800 === 0 && r.u16(p + 4) === 0x800
  }
  // Une palette peut en contenir plusieurs (Deoxys : 0x80 octets) : seule la 1re sert.
  const isPal = (p: number): boolean => {
    const n = lzSize(r, r.u32(p))
    return n >= 0x20 && n <= 0x80 && n % 0x20 === 0 && r.u16(p + 6) === 0
  }
  const pics = findRuns(r, 8, isPic, 100)
    .flatMap((run) => splitByTag(r, run))
    .filter((s) => s.len >= 200)
  const pals = findRuns(r, 8, isPal, 100)
    .flatMap((run) => splitByTag(r, run, true))
    .filter((s) => s.len >= 200)
  return { pics, pals }
}

export function renderMon(r: Reader, pic: Seg, pal: Seg, species: number, palSpecies = species): Buffer {
  const tiles = decompressLz77(r.rom, r.off(r.u32(pic.start + species * 8)))
  const palBytes = decompressLz77(r.rom, r.off(r.u32(pal.start + palSpecies * 8)))
  const rgba = Buffer.alloc(64 * 64 * 4)
  for (let ty = 0; ty < 8; ty++) {
    for (let tx = 0; tx < 8; tx++) {
      for (let y = 0; y < 8; y++) {
        for (let x = 0; x < 8; x++) {
          const byte = tiles[(ty * 8 + tx) * 32 + y * 4 + (x >> 1)] ?? 0
          const ci = x & 1 ? byte >> 4 : byte & 15
          if (ci === 0) continue
          const c = (palBytes[ci * 2] ?? 0) | ((palBytes[ci * 2 + 1] ?? 0) << 8)
          const i = ((ty * 8 + y) * 64 + tx * 8 + x) * 4
          rgba[i] = Math.round(((c & 31) * 255) / 31)
          rgba[i + 1] = Math.round((((c >> 5) & 31) * 255) / 31)
          rgba[i + 2] = Math.round((((c >> 10) & 31) * 255) / 31)
          rgba[i + 3] = 255
        }
      }
    }
  }
  return rgba
}

// Zarbi B à « ? » : images rangées après les autres espèces, palette de l'espèce.
function unownPics(r: Reader, front: Seg, back: Seg, normal: Seg, shiny: Seg | null, species: number): BattleFile[] {
  const files: BattleFile[] = []
  for (let letter = 1; letter < UNOWN_LETTERS; letter++) {
    const at = unownSpecies(letter)
    if (at >= Math.min(front.len, back.len)) break
    for (const [tag, pal] of [['', normal], ['-s', shiny]] as const) {
      if (!pal) continue
      for (const [side, pic] of [['f', front], ['b', back]] as const) {
        const own = renderMon(r, pic, pal, at, species)
        files.push({ name: `mon-${side}${tag}-${UNOWN_NUM}-${letter}.png`, data: encodePngRgba(64, 64, own) })
      }
    }
  }
  return files
}

export function extractBattleGfx(r: Reader): BattleGfx | null {
  const { pics, pals } = findTables(r)
  if (pics.length < 2 || pals.length < 1) return null
  const front = pics[0]
  const back = pics[1]
  const normal = pals[0]
  // Table Shiny = celle qui suit immédiatement la table normale, de même longueur.
  const shiny = pals.find((s) => s.start === normal.start + normal.len * 8 && s.len === normal.len) ?? null
  const count = Math.min(front.len, back.len, normal.len)
  const files: BattleFile[] = []
  const order = findDexOrder(r)
  for (let internal = 0; internal < count; internal++) {
    const id = internal === 0 ? 0 : nationalOf(order, internal) // fichiers nommés par numéro national
    if (internal > 0 && id === 0) continue // place vide (anciens Zarbi)
    try {
      files.push({ name: `mon-f-${id}.png`, data: encodePngRgba(64, 64, renderMon(r, front, normal, internal)) })
      files.push({ name: `mon-b-${id}.png`, data: encodePngRgba(64, 64, renderMon(r, back, normal, internal)) })
      if (shiny && internal < shiny.len) {
        files.push({ name: `mon-f-s-${id}.png`, data: encodePngRgba(64, 64, renderMon(r, front, shiny, internal)) })
        files.push({ name: `mon-b-s-${id}.png`, data: encodePngRgba(64, 64, renderMon(r, back, shiny, internal)) })
      }
    } catch {
      // espèce illisible : ignorée
    }
  }
  files.push(...unownPics(r, front, back, normal, shiny, internalOf(order, UNOWN_NUM)))
  return { count, files }
}