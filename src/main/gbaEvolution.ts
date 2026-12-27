// Scène d'évolution de Rouge Feu / Vert Feuille / Émeraude, lue dans la ROM : fond animé (tuiles, deux cartes,
// palettes, table des rythmes), étincelle, décor de plaine et les trois phrases. Tout est trouvé par sa forme.
import { readFile } from 'node:fs/promises'
import type { GbaEvolutionArt } from '@shared/gbaEvolution'
import { decompressLz77 } from '@shared/lz77'
import { findBattleBgTable, renderBattleBg, ENTRY_SIZE_BG } from './gbaBattleBg'
import { extractBattleTextbox } from './gbaBattleTextbox'
import { createReader, engineOf, type Reader } from './gbaMaps'
import { decode } from './gbaText'
import { encodePng } from './png'
import { activeRomPath } from './romStore'

// Rythme des palettes du fond : début, fin, nombre de tours, images d'attente (quatre étapes), suivi de 50 x 16 rangs.
const RHYTHM = Buffer.from([0, 12, 1, 6, 13, 36, 5, 2, 13, 24, 1, 2, 37, 49, 1, 6])
const PLAIN = 9 // décor de la scène : la plaine
const SPARKLE_TAG = 1001
const LIGHT_BLUE = 0x7f55 // 14e couleur des palettes du fond

/** Numéros de la table des chansons : propres à chaque jeu. */
const SOUNDS = {
  firered: { intro: 263, loop: 264, done: 259, spiral: 133, arc: 176, circle: 95, spray: 195, shine: 27 },
  emerald: { intro: 376, loop: 377, done: 371, spiral: 140, arc: 183, circle: 102, spray: 202, shine: 33 }
}

/** Octets lus par un flux LZ77 (pour trouver ce qui le suit). */
export function lzEnd(rom: Buffer, start: number): number {
  const size = rom.readUIntLE(start + 1, 3)
  let src = start + 4
  for (let dst = 0; dst < size; ) {
    const flags = rom[src++]
    for (let bit = 7; bit >= 0 && dst < size; bit--) {
      if ((flags >> bit) & 1) dst += (rom[src] >> 4) + 3, (src += 2)
      else dst++, src++
    }
  }
  return (src + 3) & ~3
}

const colors = (b: Uint8Array, o = 0, n = 16): number[] => Array.from({ length: n }, (_, i) => (b[o + i * 2] | (b[o + i * 2 + 1] << 8)) & 0x7fff)

// Trois flux voisins : les tuiles, puis deux cartes de 32x32 cases dont toutes les couleurs sont dans la banque 10.
function findBackground(rom: Buffer, before: number): { tiles: Uint8Array; map1: Uint8Array; map2: Uint8Array; end: number } | null {
  const isMap = (m: Uint8Array): boolean => m.length === 0x800 && m.every((v, i) => !(i & 1) || v >> 4 === 10 || v >> 4 === 0) && m.some((v, i) => (i & 1) === 1 && v >> 4 === 10)
  for (let p = (before - 0x8000) & ~3; p < before; p += 4) {
    if (rom[p] !== 0x10) continue
    const size = rom.readUIntLE(p + 1, 3)
    if (size < 0x400 || size > 0x4000 || size % 32) continue
    try {
      const a = lzEnd(rom, p)
      const b = rom[a] === 0x10 ? lzEnd(rom, a) : 0
      if (!b || rom[b] !== 0x10) continue
      const map1 = decompressLz77(rom, a)
      const map2 = decompressLz77(rom, b)
      if (isMap(map1) && isMap(map2)) return { tiles: decompressLz77(rom, p), map1, map2, end: lzEnd(rom, b) }
    } catch {
      // pas un flux compressé
    }
  }
  return null
}

// Les trois phrases se suivent : « évolue », « Félicitations » (avec les deux noms), « n'évolue plus ».
function findTexts(r: Reader): GbaEvolutionArt['texts'] | null {
  const next = (p: number): number => r.rom.indexOf(0xff, p) + 1
  for (let at = r.rom.indexOf(0xfd); at >= 0; at = r.rom.indexOf(0xfd, at + 1)) {
    if (r.rom[at + 1] !== 2) continue
    let start = at
    while (start > 0 && r.rom[start - 1] !== 0xff && at - start < 40) start--
    const evolving = decode(r, start)
    if (!evolving || !/évolue|is evolving/i.test(evolving)) continue
    const congrats = decode(r, next(start))
    const stopped = decode(r, next(next(start)))
    if (congrats?.includes('{STR2}') && stopped?.includes('{STR1}')) return { evolving, congrats, stopped }
  }
  return null
}

export function readGbaEvolution(r: Reader): GbaEvolutionArt | null {
  const { rom } = r
  const rhythm = rom.indexOf(RHYTHM)
  const bg = rhythm < 0 ? null : findBackground(rom, rhythm)
  if (!bg) return null
  // palette animée : la dernière avant la table qui commence au noir et monte au bleu clair
  let pal = -1
  for (let p = rhythm - 32; p > rhythm - 0x400 && pal < 0; p--) if (!(p & 1) && rom.readUInt16LE(p) === 0 && rom.readUInt16LE(p + 26) === LIGHT_BLUE) pal = p
  let sparkle = -1
  for (let p = 0; p + 16 <= rom.length && sparkle < 0; p += 4)
    if (r.u32(p + 4) === (0x20 | (SPARKLE_TAG << 16)) >>> 0 && r.u32(p + 8) === 0 && r.u32(p + 12) === 0 && r.isPtr(r.u32(p))) sparkle = p
  const texts = findTexts(r)
  const table = findBattleBgTable(r)
  const textbox = extractBattleTextbox(r)
  if (pal < 0 || sparkle < 0 || !texts || !table || !textbox) return null
  const terrain = renderBattleBg(r, table.start + PLAIN * ENTRY_SIZE_BG).other
  if (!terrain) return null
  const tile = decompressLz77(rom, r.off(r.u32(sparkle)))
  // la palette de l'étincelle : même étiquette, dans la structure qui suit
  const sparklePal = r.off(r.u32(sparkle + 16))
  const base64 = (b: Uint8Array): string => Buffer.from(b).toString('base64')
  return {
    terrain: 'data:image/png;base64,' + encodePng(240, 112, terrain.subarray(0, 240 * 112 * 3)).toString('base64'),
    tiles: base64(bg.tiles),
    maps: [base64(bg.map1), base64(bg.map2)],
    introPal: colors(rom, bg.end),
    animPal: colors(rom, pal),
    rhythm: Array.from({ length: 4 }, (_, i) => Array.from(rom.subarray(rhythm + i * 4, rhythm + i * 4 + 4))),
    ranks: Array.from({ length: 50 }, (_, i) => Array.from(rom.subarray(rhythm + 16 + i * 16, rhythm + 32 + i * 16))),
    sparkle: { pixels: Array.from({ length: 64 }, (_, i) => (i & 1 ? tile[i >> 1] >> 4 : tile[i >> 1] & 15)), palette: colors(rom, sparklePal) },
    backdrop: parseInt(textbox.palette[0].slice(1), 16),
    texts,
    sounds: SOUNDS[engineOf(r) === 'emerald' ? 'emerald' : 'firered'],
    emerald: engineOf(r) === 'emerald'
  }
}

let cached: { path: string; art: GbaEvolutionArt | null } | null = null
export async function gbaEvolutionArt(): Promise<GbaEvolutionArt | null> {
  const path = await activeRomPath()
  if (!path) return null
  if (cached?.path !== path) {
    let art: GbaEvolutionArt | null = null
    try {
      art = readGbaEvolution(createReader(await readFile(path)))
    } catch (e) {
      console.warn('scène d’évolution illisible', e)
    }
    cached = { path, art }
  }
  return cached.art
}
