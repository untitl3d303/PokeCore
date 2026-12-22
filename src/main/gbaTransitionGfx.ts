import type { Reader } from './gbaMaps'
import { encodePngRgba } from './pngRgba'
import { lzEnd } from './gbaContestGfx'
import { decompressLz77 } from '@shared/lz77'
import type { TransitionMeta } from '@shared/transitionFrames'

// Images et réglages des transitions de combat, lus dans la ROM. Tout est rangé autour des portraits du Conseil 4
// (déjà retrouvés par structure, gbaMugshot) : avant les cases des bandes = grande Ball, traînée, petite Ball ;
// après = deux personnages inutilisés, carré qui grossit, puis (Émeraude) palette + logos des deux Teams.
const BASE = 0x08000000
const BIG_TILES = 0x580 // 44 cases
const TRAIL = 0x40
const BALL = 0x200
const BANNER = 0x1e0
const UNUSED = 0x800 * 2
export const GRID_STAGES = 15
const W = 256
const H = 160

export interface TransitionSrc {
  tiles: number // cases des bandes
  map: number // carte des bandes (juste après celle de la grande Ball)
  pal: number // palette du 1er portrait (juste après celle de la Ball et sa fiche de 8 octets)
}
export interface TransitionOut {
  meta: TransitionMeta
  files: { name: string; data: Buffer }[]
}

type Rgb = [number, number, number]
function palette(r: Reader, o: number): Rgb[] {
  const ch = (v: number): number => Math.round(((v & 31) * 255) / 31)
  return Array.from({ length: 16 }, (_, i) => {
    const c = r.u16(o + i * 2)
    return [ch(c), ch(c >> 5), ch(c >> 10)] as Rgb
  })
}

function blit(out: Buffer, w: number, gfx: Uint8Array, entry: number, pal: Rgb[], x0: number, y0: number): void {
  const at = (entry & 0x3ff) * 32
  if (at + 32 > gfx.length) return
  for (let y = 0; y < 8; y++)
    for (let x = 0; x < 8; x++) {
      const sx = entry & 0x400 ? 7 - x : x
      const sy = entry & 0x800 ? 7 - y : y
      const b = gfx[at + sy * 4 + (sx >> 1)]
      const c = sx & 1 ? b >> 4 : b & 15
      if (!c) continue
      out.set([...pal[c], 255], ((y0 + y) * w + x0 + x) * 4)
    }
}

function screen(gfx: Uint8Array, map: (i: number) => number, cols: number, pal: Rgb[]): Buffer {
  const out = Buffer.alloc(W * H * 4)
  for (let ty = 0; ty < 20; ty++) for (let tx = 0; tx < cols; tx++) blit(out, W, gfx, map(ty * cols + tx), pal, tx * 8, ty * 8)
  return encodePngRgba(W, H, out)
}

function sheet(gfx: Uint8Array, tw: number, th: number, pal: Rgb[]): Buffer {
  const out = Buffer.alloc(tw * th * 64 * 4)
  for (let i = 0; i < tw * th; i++) blit(out, tw * 8, gfx, i, pal, (i % tw) * 8, Math.floor(i / tw) * 8)
  return encodePngRgba(tw * 8, th * 8, out)
}

/** Coups de lame : 7 lignes (départ x y, arrivée x y, sens), chaque bout sur un bord de l'écran, puis 7 attentes (la dernière nulle). */
export function findWipes(r: Reader): { at: number; wipes: number[][]; delays: number[] } | null {
  const edge = (x: number, y: number): boolean => x <= 240 && y <= 160 && (x === 0 || x === 240 || y === 0 || y === 160)
  for (let o = 0; o + 84 <= r.rom.length; o += 2) {
    let ok = true
    for (let i = 0; i < 7 && ok; i++) {
      const p = o + i * 10
      ok = r.u16(p + 8) <= 1 && edge(r.u16(p), r.u16(p + 2)) && edge(r.u16(p + 4), r.u16(p + 6)) && Math.abs(r.u16(p + 6) - r.u16(p + 2)) > 30
    }
    if (!ok) continue
    const delays = Array.from({ length: 7 }, (_, i) => r.u16(o + 70 + i * 2))
    if (delays[6] !== 0 || !delays.slice(0, 6).every((d) => d > 0 && d <= 30)) continue
    return { at: o, wipes: Array.from({ length: 7 }, (_, i) => Array.from({ length: 5 }, (_, k) => r.u16(o + i * 10 + k * 2))), delays }
  }
  return null
}

/** Attentes des bandes blanches : juste avant les 8 pointeurs de fonctions (petits carrés 3, coups de lame 5) qui précèdent les
 *  coups de lame. 6 bandes en Rouge Feu, 8 en Émeraude ; la suite s'arrête au pointeur qui la précède. */
export function readBarDelays(r: Reader, wipesAt: number): number[] | null {
  const end = wipesAt - 32
  for (let i = 0; i < 8; i++) if (!r.isPtr(r.u32(end + i * 4))) return null
  const out: number[] = []
  for (let p = end - 2; out.length < 9 && r.u16(p) <= 60; p -= 2) out.unshift(r.u16(p))
  return (out.length === 6 || out.length === 8) && out[0] === 0 && new Set(out).size === out.length ? out : null
}

/** Balls qui roulent : départs (-16, 256), 5 attentes, vitesses (8, -8) ; tables alignées sur 4. */
export function findBallDelays(r: Reader): number[] | null {
  for (let o = 0; o + 20 <= r.rom.length; o += 2) {
    if (r.u16(o) !== 0xfff0 || r.u16(o + 2) !== 256) continue
    const speeds = [o + 14, o + 16].some((p) => r.u16(p) === 8 && r.u16(p + 2) === 0xfff8)
    const d = Array.from({ length: 5 }, (_, i) => r.u16(o + 4 + i * 2))
    if (speeds && d[0] === 0 && d.every((v) => v < 120)) return d
  }
  return null
}

/** Nombre de voiles gris avant l'effet : appel (0, 0, N, 2, 2) = str de 2 sur la pile, mov r0/r1 #0, mov r2 #N, mov r3 #2. */
export function findFades(r: Reader): number | null {
  const found = new Set<number>()
  for (let o = 0; o + 16 <= r.rom.length; o += 2) {
    if (r.u16(o) !== 0x2002 || r.u16(o + 2) !== 0x9000) continue
    const w = [4, 6, 8, 10].map((k) => r.u16(o + k))
    const n = w.find((v) => v >> 8 === 0x22)
    if (n !== undefined && w.includes(0x2000) && w.includes(0x2100) && w.includes(0x2302) && (r.u16(o + 12) & 0xf800) === 0xf000) found.add(n & 0xff)
  }
  return found.size === 1 ? [...found][0] : null
}

export function extractTransitions(r: Reader, src: TransitionSrc): TransitionOut | null {
  const palAt = src.pal - 0x28
  if (r.u32(src.pal - 8) !== BASE + palAt) return null // fiche de palette de la Ball : elle pointe sur les 0x20 octets d'avant
  const w = findWipes(r)
  const ballDelays = findBallDelays(r)
  const fades = findFades(r)
  const barDelays = w && readBarDelays(r, w.at)
  if (!w || !barDelays || !ballDelays || fades === null) return null
  const pal = palette(r, palAt)
  const raw = (o: number, n: number): Uint8Array => r.rom.subarray(o, o + n)
  const ballAt = src.tiles - BALL
  const bigAt = ballAt - TRAIL - BIG_TILES
  const gridAt = src.tiles + BANNER + UNUSED
  const mapAt = src.map - 30 * 20 * 2
  const trail = pal[r.u8(ballAt - 0x20) & 15] // 2e case de la traînée : pleine
  const files = [
    { name: 'tr-bigball.png', data: screen(raw(bigAt, BIG_TILES), (i) => r.u16(mapAt + i * 2), 30, pal) },
    { name: 'tr-ball.png', data: sheet(raw(ballAt, BALL), 4, 4, pal) },
    { name: 'tr-grid.png', data: sheet(raw(gridAt, GRID_STAGES * 32), 1, GRID_STAGES, pal) }
  ]
  // Émeraude : palette puis 4 blocs compressés (cases et carte Aqua, cases et carte Magma)
  let p = BASE + gridAt + GRID_STAGES * 32
  const teamPal = palette(r, r.off(p))
  p += 0x20
  const blocks: Uint8Array[] = []
  for (let i = 0; i < 4 && r.u8(r.off(p)) === 0x10; i++) {
    blocks.push(decompressLz77(r.rom, r.off(p)))
    p = lzEnd(r, p)
  }
  const teams = blocks.length === 4 && blocks[1].length === 2048 && blocks[3].length === 2048
  if (teams)
    ['aqua', 'magma'].forEach((n, i) => {
      const m = blocks[i * 2 + 1]
      files.push({ name: `tr-${n}.png`, data: screen(blocks[i * 2], (k) => m[k * 2] | (m[k * 2 + 1] << 8), 32, teamPal) })
    })
  return { meta: { wipes: w.wipes, wipeDelays: w.delays, barDelays, ballDelays, fades, trail, teams }, files }
}
