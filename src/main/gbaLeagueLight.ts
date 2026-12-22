// Lumières de la Ligue (Rouge Feu / Vert Feuille) : palettes et durées lues dans la fonction du special (table
// gSpecials), puis blocs de la salle qui utilisent la palette 7 redessinés avec chacune de ces palettes.
import type { LeagueLight } from '@shared/kantoSpecials'
import { LEAGUE_LIGHT } from '@shared/kantoSpecials'
import { engineOf, renderMap, type Reader } from './gbaMaps'
import { layoutBlocks } from './romMauville'
import { specialFunc } from './romSpecialScan'
import { encodePngRgba } from './pngRgba'

const BASE = 0x08000000

export interface LightTables {
  palettes: number[][] // 16 couleurs GBA par image (la dernière = lumières éteintes)
  timers: number[]
}

// Deux jeux de tables dans la fonction : salle du Maître (1er), puis salles du Conseil des 4. Motif de chaque branche :
// ldr r0,=durées ; ldrb ; strh ; mov r0,#nombre ; strh ; ldr r0,=palettes ; mov r1,#112 (palette 7 du décor).
export function lightTables(r: Reader): { champion: LightTables; elite: LightTables } | null {
  const fn = engineOf(r) === 'firered' ? specialFunc(r, LEAGUE_LIGHT) : null
  if (fn === null) return null
  const literal = (o: number): number => r.u32(((o + 4) & ~3) + (r.u16(o) & 255) * 4) - BASE
  const found: LightTables[] = []
  for (let o = fn + 12; o < fn + 200 && found.length < 2; o += 2) {
    if (r.u16(o) !== 0x2170) continue // mov r1, #112
    const count = r.u16(o - 6)
    const ldrPal = o - 2
    const ldrTimers = o - 12
    if ((count & 0xff00) !== 0x2000 || (r.u16(ldrPal) & 0xff00) !== 0x4800 || (r.u16(ldrTimers) & 0xff00) !== 0x4800) continue
    const n = count & 255
    const pal = literal(ldrPal)
    const tim = literal(ldrTimers)
    if (n < 2 || n > 32 || pal < 0 || tim < 0 || pal + (n + 1) * 32 > r.rom.length) continue
    found.push({
      timers: Array.from({ length: n }, (_, i) => r.u8(tim + i)),
      palettes: Array.from({ length: n + 1 }, (_, p) => Array.from({ length: 16 }, (_, c) => r.u16(pal + p * 32 + c * 2)))
    })
  }
  return found.length === 2 ? { champion: found[0], elite: found[1] } : null
}

// champion : salle du Maître (la seule dont la comparaison groupe / carte mène à la 1re branche).
export function isChampionRoom(r: Reader, group: number, index: number): boolean {
  const fn = specialFunc(r, LEAGUE_LIGHT)
  if (fn === null) return false
  const want = group | (index << 8)
  for (let o = fn; o < fn + 120; o += 2)
    if ((r.u16(o) & 0xf800) === 0x4800 && r.u32(((o + 4) & ~3) + (r.u16(o) & 255) * 4) === want) return true
  return false
}

export function extractLeagueLight(
  r: Reader,
  header: number,
  champion: boolean,
  scripted: { x: number; y: number; id: number }[]
): LeagueLight | null {
  const tables = lightTables(r)
  if (!tables) return null
  const t = champion ? tables.champion : tables.elite
  const m = renderMap(r, header)
  if (!m) return null
  const blocks = layoutBlocks(r, header).blocks.map((b) => b & 0x3ff)
  const all = [...new Set([...blocks, ...scripted.map((c) => c.id)])].sort((a, b) => a - b)
  const frames = t.palettes.map((p) => renderMap(r, header, all, undefined, p)?.meta ?? null)
  const first = frames[0]
  if (!first || frames.some((f) => !f || f.ids.length !== first.ids.length)) return null
  // blocs dont au moins un pixel change d'une palette à l'autre
  const column = (buf: Buffer, k: number): Buffer => {
    const out = Buffer.alloc(16 * 32 * 4)
    for (let y = 0; y < 32; y++) buf.copy(out, y * 64, (y * first.width + k * 16) * 4, (y * first.width + k * 16 + 16) * 4)
    return out
  }
  const lit = first.ids.map((_, k) => k).filter((k) => {
    const a = column(first.pixels, k)
    return frames.some((f) => !column(f!.pixels, k).equals(a))
  })
  if (lit.length === 0) return null
  const ids = lit.map((k) => first.ids[k])
  const width = ids.length * 16
  const pixels = Buffer.alloc(width * 32 * frames.length * 4)
  frames.forEach((f, p) => {
    lit.forEach((k, n) => {
      const col = column(f!.pixels, k)
      for (let y = 0; y < 32; y++) col.copy(pixels, ((p * 32 + y) * width + n * 16) * 4, y * 64, (y + 1) * 64)
    })
  })
  const inIds = new Set(ids)
  const cells = new Map<number, { x: number; y: number; id: number }>()
  blocks.forEach((id, i) => {
    if (inIds.has(id)) cells.set(i, { x: i % m.width, y: Math.floor(i / m.width), id })
  })
  for (const c of scripted) if (inIds.has(c.id) && c.x >= 0 && c.y >= 0 && c.x < m.width) cells.set(c.y * m.width + c.x, { x: c.x, y: c.y, id: blocks[c.y * m.width + c.x] ?? c.id })
  return { png: encodePngRgba(width, 32 * frames.length, pixels).toString('base64'), ids, cells: [...cells.values()], timers: t.timers }
}
