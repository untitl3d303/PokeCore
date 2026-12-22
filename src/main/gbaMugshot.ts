import type { Reader } from './gbaMaps'
import { encodePngRgba } from './pngRgba'
import { pictureOf, trainerPicTables } from './gbaOakIntro'
import { MUG_BG_W, MUG_H, type MugshotMeta } from '@shared/mugshot'
import { extractMugshotsEm } from './gbaMugshotEm'
import type { TransitionSrc } from './gbaTransitionGfx'

// Transition « portrait » du Conseil 4 / Champion, retrouvée par structure dans la ROM :
//  - table des palettes : 7 pointeurs vers des palettes qui se suivent (0x20 octets) : 5 adversaires puis garçon, fille ;
//  - la fonction qui la charge lit aussi les cases des bandes (CpuSet de N demi-mots) et leur carte 32x20 ;
//  - la table des étapes (pointeurs de fonctions) qui contient cette fonction est suivie des tables
//    images (5 octets), échelles (5 x 2 demi-mots) et positions de départ (5 x 2 demi-mots).
const BASE = 0x08000000
export const isFn = (r: Reader, v: number): boolean => (v & 1) === 1 && r.isPtr(v)
export const fnOff = (v: number): number => (v & ~1) - BASE
const OPPONENTS = 5
const PLAYERS = 2

export function palOk(r: Reader, o: number): boolean {
  for (let i = 0; i < 16; i++) if (r.u16(o + i * 2) >= 0x8000) return false
  return true
}

function findPaletteTables(r: Reader): number[] {
  const out: number[] = []
  const n = OPPONENTS + PLAYERS
  for (let o = 0; o + n * 4 <= r.rom.length; o += 4) {
    const p0 = r.u32(o)
    if (!r.isPtr(p0) || p0 & 3) continue
    let ok = true
    for (let i = 1; i < n && ok; i++) ok = r.u32(o + i * 4) === p0 + i * 0x20
    if (!ok) continue
    const b = r.off(p0)
    if (b + n * 0x20 > r.rom.length) continue
    let all = true
    for (let i = 0; i < n && all; i++) all = palOk(r, b + i * 0x20)
    if (all) out.push(o)
  }
  return out
}

// Instructions « ldr rX, [pc, #imm] » qui lisent le mot à l'adresse `lit`.
function loadsOf(r: Reader, lit: number): number[] {
  const out: number[] = []
  for (let pc = Math.max(0, lit - 0x400); pc < lit; pc += 2) {
    const ins = r.u16(pc)
    if ((ins & 0xf800) === 0x4800 && ((pc + 4) & ~3) + (ins & 0xff) * 4 === lit) out.push(pc)
  }
  return out
}

export function ldrValue(r: Reader, pc: number): number | null {
  const ins = r.u16(pc)
  if ((ins & 0xf800) !== 0x4800) return null
  return r.u32(((pc + 4) & ~3) + (ins & 0xff) * 4)
}

function blTargets(r: Reader, fn: number, len: number): number[] {
  const out: number[] = []
  for (let pc = fn; pc + 4 <= fn + len; pc += 2) {
    const hi = r.u16(pc)
    const lo = r.u16(pc + 2)
    if ((hi & 0xf800) !== 0xf000 || (lo & 0xf800) !== 0xf800) continue
    out.push(pc + 4 + ((((hi & 0x7ff) << 21) >> 9) | ((lo & 0x7ff) << 1)))
    pc += 2
  }
  return out
}

function rgb(c: number): [number, number, number] {
  const ch = (v: number): number => Math.round(((v & 31) * 255) / 31)
  return [ch(c), ch(c >> 5), ch(c >> 10)]
}

export type { RenderIn }
export { render as renderMugshots }
export interface MugshotOut {
  meta: MugshotMeta
  files: { name: string; data: Buffer }[]
  src: TransitionSrc // emplacements réutilisés par les autres transitions
}

export function extractMugshots(r: Reader): MugshotOut | null {
  for (const table of findPaletteTables(r)) {
    const out = fromTable(r, table)
    if (out) return out
  }
  return extractMugshotsEm(r) // Émeraude : palettes en tableaux séparés, non consécutifs
}

function fromTable(r: Reader, table: number): MugshotOut | null {
  const palBase = r.off(r.u32(table))
  // mot littéral = adresse de la table, dans la fonction qui prépare les images
  let setGfx: number | null = null
  for (let o = 0; o + 4 <= r.rom.length && setGfx === null; o += 4) {
    if (r.u32(o) !== BASE + table) continue
    const loads = loadsOf(r, o)
    if (loads.length) setGfx = loads[0]
  }
  if (setGfx === null) return null
  // cases (ldr puis « mov r2, #N » = nombre de demi-mots) et carte (autre pointeur de données) juste avant
  let tiles: number | null = null
  let tileHalfs = 0
  let map: number | null = null
  for (let pc = setGfx - 0x40; pc < setGfx; pc += 2) {
    const v = ldrValue(r, pc)
    if (v === null || !r.isPtr(v) || v & 1) continue
    let count = 0
    for (let k = 2; k <= 6; k += 2) if ((r.u16(pc + k) & 0xff00) === 0x2200) count = r.u16(pc + k) & 0xff
    if (count && tiles === null) {
      tiles = r.off(v)
      tileHalfs = count
    } else if (!count && map === null) map = r.off(v)
  }
  if (tiles === null || map === null) return null
  // table des étapes : suite de pointeurs de fonctions dont l'une contient le chargement trouvé
  let steps: { start: number; idx: number } | null = null
  let best = Infinity
  for (let o = 4; o + 8 <= r.rom.length; o += 4) {
    const v = r.u32(o)
    if (!isFn(r, v)) continue
    const d = setGfx - fnOff(v)
    if (d < 0 || d >= 0x80 || d >= best) continue
    if (!isFn(r, r.u32(o + 4)) || !isFn(r, r.u32(o - 4))) continue
    best = d
    let s = o
    while (isFn(r, r.u32(s - 4))) s -= 4
    steps = { start: s, idx: (o - s) / 4 }
  }
  if (!steps) return null
  let end = steps.start
  while (isFn(r, r.u32(end))) end += 4
  const picsAt = end
  const scalesAt = picsAt + ((OPPONENTS + 1) & ~1)
  const coordsAt = scalesAt + OPPONENTS * 4
  const s16 = (o: number): number => (r.u16(o) << 16) >> 16
  const pics: number[] = []
  const scales: [number, number][] = []
  const coords: [number, number][] = []
  for (let i = 0; i < OPPONENTS; i++) {
    pics.push(r.u8(picsAt + i))
    scales.push([s16(scalesAt + i * 4), s16(scalesAt + i * 4 + 2)])
    coords.push([s16(coordsAt + i * 4), s16(coordsAt + i * 4 + 2)])
  }
  // son : « mov r0, #N » + bl dans l'étape qui lance l'adversaire (2 étapes après la préparation)
  let se: number | null = null
  const slide = r.u32(steps.start + (steps.idx + 2) * 4)
  if (isFn(r, slide)) {
    const fn = fnOff(slide)
    for (let pc = fn; pc < fn + 0x80 && se === null; pc += 2) {
      const ins = r.u16(pc)
      if ((ins & 0xff00) === 0x2000 && (r.u16(pc + 2) & 0xf800) === 0xf000 && (ins & 0xff) > 0) se = ins & 0xff
    }
  }
  // images de face du joueur : fonction (genre, 1) appelée par la création des portraits -> deux octets d'une table
  const playerPics = findPlayerPics(r, coordsAt)
  if (!playerPics) return null
  const palOffs: number[] = []
  for (let i = 0; i < OPPONENTS + PLAYERS; i++) palOffs.push(palBase + i * 0x20)
  return render(r, { palOffs, tiles, tileHalfs, map, playerPics, meta: { pics, coords, scales, playerPics, se } })
}

interface RenderIn {
  palOffs: number[] // 5 adversaires puis garçon, fille
  tiles: number
  tileHalfs: number
  map: number
  playerPics: [number, number]
  meta: MugshotMeta
}

function render(r: Reader, inp: RenderIn): MugshotOut {
  const { palOffs, tiles, tileHalfs, map, playerPics } = inp
  // bandes : une image 256x160 par adversaire et par genre (couleur 0 transparente)
  const files: { name: string; data: Buffer }[] = []
  const tileCount = Math.floor(tileHalfs / 16)
  for (let k = 0; k < OPPONENTS; k++)
    for (let g = 0; g < PLAYERS; g++) {
      const pal: number[] = []
      for (let i = 0; i < 16; i++) pal.push(r.u16(palOffs[k] + i * 2))
      for (let i = 0; i < 6; i++) pal[10 + i] = r.u16(palOffs[OPPONENTS + g] + i * 2)
      const rgba = Buffer.alloc(MUG_BG_W * MUG_H * 4)
      for (let e = 0; e < 32 * 20; e++) {
        const v = r.u16(map + e * 2)
        const t = v & 0x3ff
        if (t >= tileCount) continue
        const hf = v & 0x400
        const vf = v & 0x800
        for (let y = 0; y < 8; y++)
          for (let x = 0; x < 8; x++) {
            const sx = hf ? 7 - x : x
            const sy = vf ? 7 - y : y
            const b = r.u8(tiles + t * 32 + sy * 4 + (sx >> 1))
            const ci = sx & 1 ? b >> 4 : b & 15
            if (!ci) continue
            const [cr, cg, cb] = rgb(pal[ci])
            const i = ((Math.floor(e / 32) * 8 + y) * MUG_BG_W + (e % 32) * 8 + x) * 4
            rgba[i] = cr
            rgba[i + 1] = cg
            rgba[i + 2] = cb
            rgba[i + 3] = 255
          }
      }
      files.push({ name: `mugshot-${k}-${g}.png`, data: encodePngRgba(MUG_BG_W, MUG_H, rgba) })
    }
  const { pics: picTable, pals } = trainerPicTables(r)
  for (const id of playerPics) {
    const png = pictureOf(r, picTable, pals, id)
    if (png) files.push({ name: `tp-${id}.png`, data: png })
  }
  return { meta: inp.meta, files, src: { tiles, map, pal: palOffs[0] } }
}

// La fonction qui crée les portraits lit la table des positions (mot littéral) ; parmi les fonctions qu'elle appelle,
// celle du joueur fait « ldr r0, =table ; add r0, #N ; ldrb r0, [r0] » deux fois (fille d'abord, puis garçon).
function findPlayerPics(r: Reader, coordsAt: number): [number, number] | null {
  for (let o = 0; o + 4 <= r.rom.length; o += 4) {
    if (r.u32(o) !== BASE + coordsAt) continue
    for (const pc of loadsOf(r, o)) {
      for (const fn of blTargets(r, pc - 0x10, 0x80)) {
        const found: number[] = []
        for (let q = fn; q < fn + 0x30; q += 2) {
          const v = ldrValue(r, q)
          const add = r.u16(q + 2)
          if (v === null || !r.isPtr(v) || (add & 0xff00) !== 0x3000 || r.u16(q + 4) !== 0x7800) continue
          found.push(r.u8(r.off(v) + (add & 0xff)))
        }
        if (found.length === 2) return [found[1], found[0]]
      }
    }
  }
  return null
}
