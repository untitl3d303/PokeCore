// Portes tournantes (Émeraude : arène de Vergazon / Cimetronelle, Maison des Pièges) lues dans la ROM.
// Point d'entrée : le special « initialisation du puzzle » (EM204). Il appelle, dans l'ordre : la fonction qui dit si la
// carte courante a un puzzle, celle qui charge sa configuration, puis celle qui remet les orientations. On les exécute à
// l'émulateur Thumb pour chaque carte (la configuration choisie = pointeur + nombre écrits en mémoire), et on retrouve les
// tables de la grappe de code par leur forme : dispositions des bras, cases touchées par un pas, positions des bras
// pendant un quart de tour, feuilles de tuiles des 8 formes (+ palette d'objets et durée de rotation).
import { Cpu, Memory } from '@shared/thumb'
import { blTargets, romLiterals } from '@shared/romScan'
import { codeCluster } from '@shared/romCluster'
import { EM_SPECIAL_ONLY } from '@shared/specialMap'
import type { RotGateData, RotGatePuzzle } from '@shared/rotatingGate'
import { encodePngRgba } from './png'
import { drawSprite } from './gbaSpriteKit'
import { findMapTable, type Reader } from './gbaMaps'
import { specialFunc } from './romSpecialScan'
import { paletteByTag, spritePalette } from './gbaSprites'

const NPC_1_TAG = 0x1103 // étiquette de la 1re palette de PNJ (case 2 des palettes d'objets)
const BASE = 0x08000000
const EM_INIT_PUZZLE = EM_SPECIAL_ONLY + 204

export interface RotGateOut {
  data: RotGateData
  png: Buffer
}

const ptrOf = (r: Reader, v: number): number | null => (v >= BASE && v < BASE + r.rom.length ? v - BASE : null)

// Une configuration : enregistrements de 8 octets {x s16, y s16, forme u8, orientation u8, 2 octets de remplissage}.
function readGates(r: Reader, off: number, count: number): { x: number; y: number; shape: number; orient: number }[] | null {
  const out = []
  for (let i = 0; i < count; i++) {
    const o = off + i * 8
    const x = r.u16(o)
    const y = r.u16(o + 2)
    const shape = r.u8(o + 4)
    const orient = r.u8(o + 5)
    if (x > 255 || y > 255 || shape >= 12 || orient >= 4 || r.u16(o + 6) !== 0) return null
    out.push({ x, y, shape, orient })
  }
  return out
}

// Puzzles : pour chaque carte, on exécute « y a-t-il un puzzle ? » puis « charger la configuration ».
function readPuzzles(r: Reader, targets: number[]): RotGatePuzzle[] {
  const mt = findMapTable(r)
  if (!mt || targets.length < 2) return []
  const [kind, load] = targets
  const kindLits = romLiterals(r.rom, kind, 30)
  const save = kindLits.find((v) => v >>> 24 === 3) // pointeur vers le bloc de sauvegarde (IWRAM)
  const loadVars = romLiterals(r.rom, load, 40).filter((v) => v >>> 24 === 2) // dans l'ordre d'apparition : pointeur de configuration, nombre de portes, puis le tableau des sprites
  if (save === undefined || loadVars.length < 2) return []
  const [cfgVar, countVar] = loadVars
  const mem = new Memory(r.rom)
  const block = 0x02010000
  const out: RotGatePuzzle[] = []
  mt.groups.forEach((maps, group) =>
    maps.forEach((_, map) => {
      const cpu = new Cpu(mem)
      mem.w8(save, block & 255)
      mem.w8(save + 1, (block >> 8) & 255)
      mem.w8(save + 2, (block >> 16) & 255)
      mem.w8(save + 3, block >>> 24)
      mem.w8(block + 4, group) // location.mapGroup puis mapNum
      mem.w8(block + 5, map)
      try {
        if (cpu.call(kind, [], 2000) === 0) return
        mem.w8(cfgVar, 0)
        mem.w8(countVar, 0)
        cpu.call(load, [], 4000)
      } catch {
        return
      }
      const off = ptrOf(r, mem.r32(cfgVar))
      const count = mem.r8(countVar)
      const gates = off === null || count < 1 || count > 12 ? null : readGates(r, off, count)
      if (gates) out.push({ group, map, gates })
    })
  )
  return out
}

// Table de 16 cases d'un pas (4 x 4) : 255 = rien, sinon sens (1 = anti-horaire, 2 = horaire) << 4 | bras. Quatre tables à la suite.
function rotationInfo(r: Reader, ptrs: number[]): number[][] | null {
  const ok = (o: number): boolean => {
    let n = 0
    for (let i = 0; i < 16; i++) {
      const v = r.u8(o + i)
      if (v === 255) continue
      if (v >> 4 !== 1 && v >> 4 !== 2) return false
      if ((v & 15) > 7) return false
      n++
    }
    return n === 4
  }
  for (const p of ptrs) {
    if (ptrs.includes(p + 16) && ptrs.includes(p + 32) && ptrs.includes(p + 48) && [0, 16, 32, 48].every((d) => ok(p + d))) {
      return [0, 16, 32, 48].map((d) => Array.from({ length: 16 }, (_, i) => r.u8(p + d + i)))
    }
  }
  return null
}

// Positions des bras pendant un quart de tour : 8 couples (x, y) signés, chacun sur 4 octets (2 de remplissage).
function armPositions(r: Reader, ptrs: number[]): { cw: number[]; acw: number[] } | null {
  const read = (p: number): number[] | null => {
    const v: number[] = []
    for (let i = 0; i < 8; i++) {
      const x = (r.u8(p + i * 4) << 24) >> 24
      const y = (r.u8(p + i * 4 + 1) << 24) >> 24
      if (Math.abs(x) > 2 || Math.abs(y) > 2 || r.u16(p + i * 4 + 2) !== 0) return null
      v.push(x, y)
    }
    return v
  }
  for (const p of ptrs) {
    if (!ptrs.includes(p + 32)) continue
    const a = read(p)
    const b = read(p + 32)
    // le 3e couple du sens horaire et le 5e du sens anti-horaire sont l'axe (0, 0) : case du pivot
    if (a && b && a[4] === 0 && a[5] === 0 && b[8] === 0 && b[9] === 0) return { cw: a, acw: b }
  }
  return null
}

// 12 formes x (4 bras x 2 : bras court, bras long) ; le bras ouest est toujours vide, nord et est toujours présents.
function armLayout(r: Reader, ptrs: number[]): number[] | null {
  for (const p of ptrs) {
    const v = Array.from({ length: 96 }, (_, i) => r.u8(p + i))
    if (v.some((b) => b > 1)) continue
    let good = true
    for (let k = 0; k < 12; k++) if (v[k * 8] !== 1 || v[k * 8 + 2] !== 1 || v[k * 8 + 6] !== 0 || v[k * 8 + 7] !== 0) good = false
    if (good) return v
  }
  return null
}

interface Sheet {
  off: number
  size: number
}

// Feuilles de tuiles : 8 entrées {pointeur, taille u16, étiquette u16} aux étiquettes qui se suivent.
function sheetTable(r: Reader, ptrs: number[]): { table: number; sheets: Sheet[] } | null {
  for (const p of ptrs) {
    const sheets: Sheet[] = []
    for (let i = 0; i < 8; i++) {
      const o = p + i * 8
      const dataPtr = ptrOf(r, r.u32(o))
      const size = r.u16(o + 4)
      if (dataPtr === null || (size !== 0x200 && size !== 0x800) || r.u16(o + 6) !== r.u16(p + 6) + i) {
        sheets.length = 0
        break
      }
      sheets.push({ off: dataPtr, size })
    }
    if (sheets.length === 8) return { table: p, sheets }
  }
  return null
}

// Gabarit de sprite {étiquette de tuiles, étiquette de palette 0xFFFF, OAM, anims, images, anims affines, rappel}.
function templates(r: Reader, ptrs: number[], tag: number): { oam: number; affine: number; callback: number }[] {
  const out: { oam: number; affine: number; callback: number }[] = []
  for (const p of ptrs) {
    if (r.u16(p) !== tag || r.u16(p + 2) !== 0xffff) continue
    const oam = ptrOf(r, r.u32(p + 4))
    const affine = ptrOf(r, r.u32(p + 16))
    const callback = ptrOf(r, r.u32(p + 20) & ~1)
    if (oam !== null && affine !== null && callback !== null) out.push({ oam, affine, callback })
  }
  return out
}

// Durée (images) de l'animation affine `index` : celle de sa 2e commande (la 1re fixe l'échelle, la 2e fait tourner).
function spinFrames(r: Reader, table: number, index: number): number {
  const anim = ptrOf(r, r.u32(table + index * 4))
  return anim === null ? 0 : r.u8(anim + 8 + 5)
}

// Bruitage de la rotation : dans le rappel du sprite, un « movs r0, #n » suivi d'un appel (PlaySE).
function spinSound(r: Reader, callback: number): number | null {
  for (let o = callback; o < callback + 0x60; o += 2) {
    const a = r.u16(o)
    if ((a & 0xff00) === 0x2000 && (a & 0xff) > 1 && (r.u16(o + 2) & 0xf800) === 0xf000 && (r.u16(o + 4) & 0xf800) === 0xf800) return a & 0xff
  }
  return null
}

export function extractRotGate(r: Reader): RotGateOut | null {
  const entry = specialFunc(r, EM_INIT_PUZZLE)
  if (entry === null) return null
  const targets = blTargets(r.rom, BASE + entry, 8)
  const cluster = codeCluster(r.rom, BASE + entry)
  // les autres fonctions du fichier (collisions, sprites) ne sont pas appelées depuis l'entrée : on lit les pools de tout le
  // morceau de code, du 1er appel de l'entrée jusqu'un peu après elle
  const lo = Math.min(...cluster.funcs) - BASE
  const set = new Set<number>()
  for (let o = lo; o < entry + 0x400; o += 4) {
    const p = ptrOf(r, r.u32(o))
    if (p !== null && (r.u32(o) & 1) === 0) set.add(p)
  }
  const ptrs = [...set]
  const puzzles = readPuzzles(r, targets)
  const rot = rotationInfo(r, ptrs)
  const arms = armPositions(r, ptrs)
  const layout = armLayout(r, ptrs)
  const sheets = sheetTable(r, ptrs)
  if (!puzzles.length || !rot || !arms || !layout || !sheets) return null
  const tpl = templates(r, ptrs, r.u16(sheets.table + 6))
  if (tpl.length < 2) return null
  const palNum = (r.u16(tpl[0].oam + 4) >> 12) & 15
  const affine = tpl[0].affine
  const slow = spinFrames(r, affine, 8)
  const fast = spinFrames(r, affine, 16)
  const se = spinSound(r, tpl[0].callback)
  if (!slow || !fast || se === null) return null
  // palette d'objets : la case `palNum` (2) est celle de la 1re palette de PNJ (étiquette 0x1103, repli : objet 0)
  const pal = paletteByTag(r, NPC_1_TAG) ?? spritePalette(r, 0)
  if (!pal) return null
  const rgb = pal.map((c) => ((c >> 19) & 31) | (((c >> 11) & 31) << 5) | (((c >> 3) & 31) << 10)) // RGB 24 bits -> 15 bits
  // feuille : les 8 formes l'une sous l'autre, 64 de large
  const dims = sheets.sheets.map((s) => (s.size === 0x800 ? 64 : 32))
  const height = dims.reduce((a, b) => a + b, 0)
  const rgba = Buffer.alloc(64 * height * 4)
  let y = 0
  const shapes = sheets.sheets.map((s, i) => {
    drawSprite(rgba, 64, 0, r.rom.subarray(s.off, s.off + s.size), 0, dims[i], dims[i], rgb, y)
    const rec = { y, size: dims[i] }
    y += dims[i]
    return rec
  })
  const data: RotGateData = { puzzles, rot, cw: arms.cw, acw: arms.acw, layout, shapes, png: 'rotgate.png', palNum, se, slowFrames: slow, fastFrames: fast }
  return { data, png: encodePngRgba(64, height, rgba) }
}
