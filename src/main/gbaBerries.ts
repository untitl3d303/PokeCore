// Baies d'Émeraude lues dans la ROM, par structure (jamais d'adresse en dur) :
// - table des baies (43 x 28 octets : nom, rendement, durée d'un stade, saveurs, douceur...) ;
// - mots « Baie » / « Baies » du texte de GetBerryCountString (retrouvés depuis le special EM46) ;
// - images des arbres : 43 tables d'images (sol, pousse, 6 images d'arbre) + 43 tables de palettes (planche d'objet).
import type { Reader } from './gbaMaps'
import { engineOf } from './gbaMaps'
import { encodePngRgba } from './pngRgba'
import { decode } from './gbaText'
import { infosWithImages, paletteByTag } from './gbaSprites'
import { specialFunc } from './romSpecialScan'
import { BERRY_COUNT, BERRY_FRAME_H, BERRY_FRAME_W, BERRY_SHEET_FRAMES, type BerryInfo } from '@shared/berryTree'
import { EM_SPECIAL_ONLY } from '@shared/specialMap'

const ENTRY = 28 // taille d'une baie dans la table
const NPC_1_TAG = 0x1103 // repli seulement : étiquette de palette « PNJ 1 » (les suivantes sont consécutives)
const FIRST_NPC_SLOT = 2 // numéro de la 1re palette de PNJ dans les cases de palettes d'objets

export interface BerryRom {
  infos: BerryInfo[]
  oneWord: string // « Baie » (une seule)
  manyWord: string // « Baies »
  wordFirst: boolean // le mot passe avant le nom (français « BAIE ORAN ») ou après (anglais « ORAN BERRY »)
  sheets: Buffer[] // PNG par baie : 9 images de 16 x 32 (voir shared/berryTree.ts)
}

export interface BerrySeed {
  tree: number
  berry: number
  stage: number
}

// Forme écrite dans le cache (berries.json) : images en base64, arbres de départ de la nouvelle partie.
export interface BerryPack extends Omit<BerryRom, 'sheets'> {
  sheets: string[]
  seeds: BerrySeed[]
}

export const packBerries = (rom: BerryRom, seeds: BerrySeed[]): BerryPack => ({ ...rom, sheets: rom.sheets.map((b) => b.toString('base64')), seeds })

export function unpackBerries({ seeds, sheets, ...rest }: BerryPack): { rom: BerryRom; seeds: BerrySeed[] } {
  return { rom: { ...rest, sheets: sheets.map((b) => Buffer.from(b, 'base64')) }, seeds }
}

function validEntry(r: Reader, o: number): boolean {
  let len = 0
  while (len < 7 && r.u8(o + len) !== 0xff) len++
  if (len === 0 || len > 6) return false
  const firm = r.u8(o + 7)
  const size = r.u16(o + 8)
  const max = r.u8(o + 10)
  const min = r.u8(o + 11)
  const dur = r.u8(o + 20)
  if (firm > 5 || size > 9999 || max < 1 || max > 20 || min < 1 || min > max || dur < 1 || dur > 48) return false
  if (!r.isPtr(r.u32(o + 12)) || !r.isPtr(r.u32(o + 16))) return false
  for (let k = 21; k < 26; k++) if (r.u8(o + k) > 100) return false
  return r.u8(o + 26) <= 100
}

// Table des 43 baies : suite de 43 fiches de 28 octets plausibles (la baie Enigma, la dernière, a fermeté et taille à 0).
export function findBerryTable(r: Reader): number | null {
  const limit = r.rom.length - BERRY_COUNT * ENTRY
  for (let o = 0; o < limit; o += 4) {
    if (!validEntry(r, o)) continue
    let ok = true
    for (let k = 1; k < BERRY_COUNT && ok; k++) ok = validEntry(r, o + k * ENTRY)
    if (ok) return o
  }
  return null
}

function bytesOfPicTable(r: Reader, p: number): number | null {
  if (!r.isPtr(p)) return null
  const o = r.off(p)
  if (o + BERRY_SHEET_FRAMES * 8 > r.rom.length) return null
  const ptr = (k: number): number => r.u32(o + k * 8)
  const size = (k: number): number => r.u16(o + k * 8 + 4)
  for (let k = 0; k < BERRY_SHEET_FRAMES; k++) {
    if (!r.isPtr(ptr(k)) || r.u16(o + k * 8 + 6) !== 0 || size(k) !== (k < 3 ? 128 : 256)) return null
  }
  if (ptr(2) !== ptr(1) + 128) return null
  for (let k = 4; k < BERRY_SHEET_FRAMES; k++) if (ptr(k) !== ptr(3) + (k - 3) * 256) return null
  return o
}

function isSlotTable(r: Reader, p: number): boolean {
  if (!r.isPtr(p)) return false
  const o = r.off(p)
  const s = r.u8(o + 2)
  return r.u8(o) === 3 && r.u8(o + 1) === 4 && s >= 2 && s <= 5 && r.u8(o + 3) === s && r.u8(o + 4) === s
}

// Première suite de 43 pointeurs tous valides selon `ok` ; renvoie le décalage de la suite
function pointerRun(r: Reader, ok: (p: number) => boolean): number | null {
  let run = 0
  for (let o = 0; o + 4 <= r.rom.length; o += 4) {
    run = ok(r.u32(o)) ? run + 1 : 0
    if (run === BERRY_COUNT) return o - (BERRY_COUNT - 1) * 4
  }
  return null
}

const literal = (r: Reader, at: number): number => {
  const h = r.u16(at)
  return (h & 0xf800) === 0x4800 ? r.u32((((at + 4) & ~3) + (h & 255) * 4)) : 0
}
// BL (2 demi-mots) en `at` : décalage de fichier de la cible, -1 si ce n est pas un BL
const blTarget = (r: Reader, at: number): number => {
  const h = r.u16(at)
  const l = r.u16(at + 2)
  if ((h & 0xf800) !== 0xf000 || (l & 0xf800) !== 0xf800) return -1
  return at + 4 + (((h & 0x7ff) << 21) >> 9) + ((l & 0x7ff) << 1)
}

// Mots « Baie » / « Baies » : EM46 appelle (dernier appel) GetBerryCountStringByBerryType, dont le 2e appel est GetBerryCountString ;
// cette dernière charge les deux mots (« pluriel » d'abord, puis « singulier » si la quantité est inférieure à 2).
export function findBerryWords(r: Reader): { one: string; many: string; wordFirst: boolean } | null {
  const f = specialFunc(r, EM_SPECIAL_ONLY + 46)
  if (f === null) return null
  let last = -1
  for (let o = f; o < f + 0x40; o += 2) if (blTarget(r, o) >= 0) last = o
  const byType = last < 0 ? -1 : blTarget(r, last)
  if (byType < 0) return null
  const calls: number[] = []
  for (let o = byType; o < byType + 0x20; o += 2) if (blTarget(r, o) >= 0) calls.push(o)
  if (calls.length < 2) return null
  const g = blTarget(r, calls[1])
  // ordre des mots : la fonction recopie d abord le nom de la baie (reçu en r1) si le mot vient après (USA : le nom est copié
  // sans être gardé) ; si le mot vient avant (FR), elle met le nom de côté (add r4, r1, #0 = 0x1C0C) avant le 1er appel
  let wordFirst = false
  for (let o = g; o < g + 0x10; o += 2) {
    if (blTarget(r, o) >= 0) break
    if (r.u16(o) === 0x1c0c) wordFirst = true
  }
  const lits: number[] = []
  for (let o = g; o < g + 0x10; o += 2) {
    const v = literal(r, o)
    if (r.isPtr(v)) lits.push(v)
  }
  if (lits.length < 2) return null
  const many = decode(r, r.off(lits[0]))
  const one = decode(r, r.off(lits[1]))
  return one && many && one.length > 0 && many.length >= one.length ? { one, many, wordFirst } : null
}

// Images : un arbre = sol (16 x 16), pousse (2 images 16 x 16), arbre (6 images 16 x 32) ; chaque stade a sa case de palette.
function sheetOf(r: Reader, pic: number, slots: number, pals: Map<number, number[]>): Buffer | null {
  const W = BERRY_FRAME_W
  const H = BERRY_FRAME_H
  const rgba = Buffer.alloc(W * BERRY_SHEET_FRAMES * H * 4)
  const stageOf = [0, 1, 1, 2, 2, 3, 3, 4, 4]
  for (let f = 0; f < BERRY_SHEET_FRAMES; f++) {
    const pal = pals.get(r.u8(slots + stageOf[f]))
    if (!pal) return null
    const data = r.off(r.u32(pic + f * 8))
    const h = f < 3 ? 16 : 32
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < W; x++) {
        const byte = r.u8(data + ((y >> 3) * 2 + (x >> 3)) * 32 + (y & 7) * 4 + ((x & 7) >> 1))
        const ci = x & 1 ? byte >> 4 : byte & 15
        if (ci === 0) continue
        const c = pal[ci]
        const p = ((H - h + y) * W * BERRY_SHEET_FRAMES + f * W + x) * 4 // images basses alignées sur le bas de la case
        rgba[p] = c >> 16
        rgba[p + 1] = (c >> 8) & 255
        rgba[p + 2] = c & 255
        rgba[p + 3] = 255
      }
    }
  }
  return encodePngRgba(W * BERRY_SHEET_FRAMES, H, rgba)
}

const cache = new WeakMap<Reader, BerryRom | null>()

// null = pas Émeraude, ou structure non reconnue
export function extractBerries(r: Reader): BerryRom | null {
  if (cache.has(r)) return cache.get(r) ?? null
  const out = scan(r)
  cache.set(r, out)
  return out
}

function scan(r: Reader): BerryRom | null {
  if (engineOf(r) !== 'emerald') return null
  const table = findBerryTable(r)
  const picRun = pointerRun(r, (p) => bytesOfPicTable(r, p) !== null)
  const slotRun = pointerRun(r, (p) => isSlotTable(r, p))
  const words = findBerryWords(r)
  if (table === null || picRun === null || slotRun === null || !words) return null
  // palette « PNJ 1 » = celle des objets d'événement qui utilisent ces tables d'images (arbre générique, tables de Baie Pecha)
  const pics = new Set<number>(Array.from({ length: BERRY_COUNT }, (_, i) => bytesOfPicTable(r, r.u32(picRun + i * 4))!))
  const baseTag = infosWithImages(r, pics)[0]?.paletteTag ?? NPC_1_TAG
  const pals = new Map<number, number[]>() // case de palette (2 à 5) -> palette « PNJ 1 à 4 »
  for (let slot = FIRST_NPC_SLOT; slot < FIRST_NPC_SLOT + 4; slot++) {
    const pal = paletteByTag(r, baseTag + slot - FIRST_NPC_SLOT)
    if (pal) pals.set(slot, pal)
  }
  const infos: BerryInfo[] = []
  const sheets: Buffer[] = []
  for (let i = 0; i < BERRY_COUNT; i++) {
    const o = table + i * ENTRY
    infos.push({ name: decode(r, o, true) ?? '', stageHours: r.u8(o + 20), minYield: r.u8(o + 11), maxYield: r.u8(o + 10), flavors: [r.u8(o + 21), r.u8(o + 22), r.u8(o + 23), r.u8(o + 24), r.u8(o + 25)], smoothness: r.u8(o + 26) })
  }
  for (let i = 0; i < BERRY_COUNT; i++) {
    const pic = bytesOfPicTable(r, r.u32(picRun + i * 4))!
    const slots = r.off(r.u32(slotRun + i * 4))
    const png = sheetOf(r, pic, slots, pals)
    if (!png) return null
    sheets.push(png)
  }
  return { infos, oneWord: words.one, manyWord: words.many, wordFirst: words.wordFirst, sheets }
}
