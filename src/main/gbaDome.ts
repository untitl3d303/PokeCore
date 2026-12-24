// Dôme de Combat d'Émeraude, lu dans la ROM par structure (rien en dur, rien copié) :
// - images du tableau et de la fiche : 12 blocs compressés qui se suivent (tailles décompressées reconnaissables) ;
// - tracés des victoires : 16 x 4 pointeurs vers des listes {x, y, tuile}, avec 16 x 4 compteurs ;
// - places des noms : 16 couples {colonne 0 / 1, ordonnée multiple de 16}, suivis des 31 boutons {x, y} ;
// - textes : 92 pointeurs de textes à la suite (potentiel 17, style 32, statistiques 43) puis 22 (matchs 15, victoires 7) ;
// - points de style par attaque (355 x 16 octets 0 / 1) puis 31 lignes de seuils ;
// - confettis : feuille d'images de 17 tuiles et sa palette (étiquette 1001).
import { decompressLz77 } from '@shared/lz77'
import type { FontData } from '@shared/battleUi'
import type { DomeTexts } from '@shared/frontierDome'
import type { Reader } from './gbaMaps'
import { decode } from './gbaText'
import { extractNormalFont } from './gbaBattleFont'

export interface DomeLine { x: number; y: number; tile: number }
export interface DomeData {
  texts: DomeTexts
  gfx: { treeTiles: string; treeMap: string; cardTiles: string; cardMap: string; cardBg: string; buttons: string; pal: string; buttonPal: string; matchPal: string } // base64
  names: number[][] // par tête de série : [colonne, ordonnée]
  buttons: number[][] // 16 dresseurs (par tête de série) puis 15 matchs : [x, y]
  lines: DomeLine[][][] // [tête de série][tour]
  movePoints: number[][]
  thresholds: number[][]
  confetti: { tiles: string; pal: string } | null
  font: FontData | null
}

const MOVES = 355
const b64 = (a: Uint8Array): string => Buffer.from(a).toString('base64')

// Longueur d'un bloc compressé du BIOS (sans le décompresser) : null si ce n'en est pas un
function lzBlock(r: Reader, o: number): { size: number; end: number } | null {
  const rom = r.rom
  if (o < 0 || o + 4 > rom.length || rom[o] !== 0x10) return null
  const size = rom[o + 1] | (rom[o + 2] << 8) | (rom[o + 3] << 16)
  if (size < 8 || size > 0x8000) return null
  let s = o + 4
  let d = 0
  while (d < size) {
    if (s >= rom.length) return null
    const flags = rom[s++]
    for (let b = 7; b >= 0 && d < size; b--) {
      if ((flags >> b) & 1) {
        const len = (rom[s] >> 4) + 3
        if ((((rom[s] & 15) << 8) | rom[s + 1]) + 1 > d) return null
        s += 2
        d += len
      } else {
        s++
        d++
      }
    }
  }
  return { size, end: (s + 3) & ~3 }
}

export function findDomeBlocks(r: Reader): number[] | null {
  const want: Record<number, number> = { 2: 0x800, 3: 0x800, 4: 0x800, 6: 0x2000, 7: 0x800, 8: 0x600, 9: 0x200 }
  for (let p = 0; p < r.rom.length - 64; p += 4) {
    if (r.rom[p] !== 0x10) continue
    const at: number[] = []
    let q = p
    for (let i = 0; i < 12; i++) {
      const b = lzBlock(r, q)
      if (!b || (want[i] !== undefined && b.size !== want[i])) break
      at.push(q)
      q = b.end
    }
    if (at.length === 12) return at
  }
  return null
}

export function findDomeLines(r: Reader): DomeLine[][][] | null {
  const rom = r.rom
  const list = (p: number, n: number): DomeLine[] | null => {
    if (!r.isPtr(p)) return null
    const o = r.off(p)
    const out: DomeLine[] = []
    for (let i = 0; i < n; i++) {
      const x = r.u8(o + i * 4)
      const y = r.u8(o + i * 4 + 1)
      if (x > 31 || y > 31) return null
      out.push({ x, y, tile: r.u16(o + i * 4 + 2) })
    }
    return out
  }
  for (let p = 0; p + 320 <= rom.length; p += 4) {
    if (!r.isPtr(r.u32(p)) || !r.isPtr(r.u32(p + 4)) || !r.isPtr(r.u32(p + 252))) continue
    let all = true
    for (let i = 0; i < 64 && all; i++) all = r.isPtr(r.u32(p + i * 4))
    if (!all) continue
    const counts = Array.from(rom.subarray(p + 256, p + 320))
    if (counts.some((c) => c === 0 || c > 40)) continue
    const lines = Array.from({ length: 16 }, (_, t) => Array.from({ length: 4 }, (_, k) => list(r.u32(p + (t * 4 + k) * 4), counts[t * 4 + k])))
    if (lines.every((t) => t.every((l) => l !== null))) return lines as DomeLine[][][]
  }
  return null
}

export function findDomeNames(r: Reader): { at: number; names: number[][]; buttons: number[][] } | null {
  const rom = r.rom
  for (let p = 0; p + 94 <= rom.length; p += 1) {
    if (rom[p] > 1 || rom[p + 1] > 112 || rom[p + 1] % 16 || rom[p + 2] > 1) continue
    const names = Array.from({ length: 16 }, (_, i) => [rom[p + i * 2], rom[p + i * 2 + 1]])
    if (!names.every((n) => n[0] <= 1 && n[1] <= 112 && n[1] % 16 === 0) || new Set(names.map((n) => n[0] * 8 + n[1] / 16)).size !== 16) continue
    const buttons = Array.from({ length: 31 }, (_, i) => [rom[p + 32 + i * 2], rom[p + 33 + i * 2]])
    if (buttons.every((b) => b[0] > 0 && b[0] < 240 && b[1] > 0 && b[1] < 160)) return { at: p, names, buttons }
  }
  return null
}

// Plus longues suites de pointeurs vers des textes (au moins `min`)
function textRuns(r: Reader, min: number): { at: number; texts: string[] }[] {
  const out: { at: number; texts: string[] }[] = []
  let run: string[] = []
  let start = 0
  const flush = (): void => {
    if (run.length >= min) out.push({ at: start, texts: run })
    run = []
  }
  for (let p = 0; p + 4 <= r.rom.length; p += 4) {
    const v = r.u32(p)
    const s = r.isPtr(v) ? decode(r, r.off(v)) : null
    if (s === null) flush()
    else {
      if (run.length === 0) start = p
      run.push(s)
    }
  }
  flush()
  return out
}

// Les 4 noms de tour : la table dont les 2 derniers noms commencent les textes de la demi-finale et de la finale
function findRounds(r: Reader, matches: string[]): string[] | null {
  const at = (p: number): string | null => (r.isPtr(r.u32(p)) ? decode(r, r.off(r.u32(p))) : null)
  for (let p = 0; p + 16 <= r.rom.length; p += 4) {
    const semi = at(p + 8)
    if (!semi || semi.length >= matches[12].length || semi.length < 4 || !matches[12].startsWith(semi)) continue
    const names = [at(p), at(p + 4), semi, at(p + 12)]
    const ok = names.every((n) => n !== null && n.length >= 4 && n.length <= 16) && new Set(names).size === 4 && matches[14].startsWith(names[3]!)
    if (ok) return names as string[]
  }
  return null
}

// Titre du tableau : texte en capitales cité par la fonction qui charge le fond du tableau
function findTitle(r: Reader, treeMapAt: number): string {
  const ref = 0x08000000 + treeMapAt
  for (let p = 0; p + 4 <= r.rom.length; p += 4) {
    if (r.u32(p) !== ref) continue
    for (let q = p; q <= p + 0x200; q += 4) {
      const v = r.u32(q)
      const s = r.isPtr(v) ? decode(r, r.off(v)) : null
      if (s && s.length >= 8 && s.length <= 24 && /^\p{Lu}[\p{Lu} ’'-]+$/u.test(s)) return s
    }
  }
  return ''
}

export function findDomeStyles(r: Reader): { movePoints: number[][]; thresholds: number[][] } | null {
  const rom = r.rom
  const size = MOVES * 16
  let bits = 0 // octets 0 / 1 à la suite jusqu'ici
  for (let p = 0; p + 31 * 16 < rom.length; p++) {
    bits = rom[p] <= 1 ? bits + 1 : 0
    if (bits < size) continue
    const start = p - size + 1
    if (start % 4 || rom.subarray(start, start + 16).some((v) => v !== 0)) continue
    const th = start + size
    const rows = Array.from({ length: 31 }, (_, i) => Array.from(rom.subarray(th + i * 16, th + i * 16 + 16)))
    const used = rows.slice(0, 27)
    if (!rows.slice(27).every((row) => row.every((v) => v === 0)) || !used.every((row) => row.some((v) => v > 0) && row.every((v) => v <= 7))) continue
    return { movePoints: Array.from({ length: MOVES }, (_, m) => Array.from(rom.subarray(start + m * 16, start + m * 16 + 16))), thresholds: rows }
  }
  return null
}

function findConfetti(r: Reader): { tiles: string; pal: string } | null {
  let tiles: string | null = null
  let pal: string | null = null
  const block = (p: number, size: number): string | null => {
    const v = r.u32(p)
    if (!r.isPtr(v) || lzBlock(r, r.off(v))?.size !== size) return null
    return b64(decompressLz77(r.rom, r.off(v)))
  }
  for (let p = 0; p + 8 <= r.rom.length && !(tiles && pal); p += 4) {
    if (r.u32(p + 4) === ((1001 << 16) | 0x220)) tiles ??= block(p, 0x220)
    else if (r.u32(p + 4) === 1001) pal ??= block(p, 32)
  }
  return tiles && pal ? { tiles, pal } : null
}

export function extractDome(r: Reader): DomeData | null {
  const blocks = findDomeBlocks(r)
  const lines = findDomeLines(r)
  const seats = findDomeNames(r)
  const styles = findDomeStyles(r)
  if (!blocks || !lines || !seats || !styles) return null
  const runs = textRuns(r, 22)
  // le couple : exactement 92 textes puis, juste après, 22
  const after = (a: { at: number }): { texts: string[] } | undefined => runs.find((x) => x.texts.length === 22 && x.at > a.at && x.at <= a.at + 92 * 4 + 64)
  const big = runs.find((x) => x.texts.length === 92 && after(x))
  if (!big) return null
  const t = big.texts
  const s = after(big)!.texts
  const rounds = findRounds(r, s)
  if (!rounds) return null
  const out = (i: number): string => b64(decompressLz77(r.rom, blocks[i]))
  return {
    texts: { potential: t.slice(0, 17), style: t.slice(17, 49), stats: t.slice(49, 92), matches: s.slice(0, 15), wins: s.slice(15, 22), rounds, title: findTitle(r, blocks[2]) },
    gfx: { treeTiles: out(0), treeMap: out(2), cardTiles: out(5), cardMap: out(6), cardBg: out(7), buttons: out(8), pal: out(9), buttonPal: out(10), matchPal: out(11) },
    names: seats.names,
    buttons: seats.buttons,
    lines,
    ...styles,
    confetti: findConfetti(r),
    font: extractNormalFont(r)
  }
}
