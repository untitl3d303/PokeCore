// Specials de Lavandia et de la Route 110 (Émeraude) exécutés tels quels dans la ROM par l'émulateur Thumb.
// - Arène de Voltère : EM142 MauvilleGymSetDefaultBarriers, EM143 MauvilleGymPressSwitch, EM147 MauvilleGymDeactivatePuzzle.
//   Ils lisent / posent des blocs de la carte : MapGridGetMetatileIdAt (1er appel de EM142) répond avec la grille du moment,
//   MapGridSetMetatileIdAt (1er appel de EM143) est noté (x, y, bloc, collision) puis rejoué par la scène comme setmetatile.
//   Coordonnées de la ROM = case + 7 (MAP_OFFSET, lu dans les appels : on retire la plus petite marge observée).
// - Piste Cyclable : EM228 GetRecordedCyclingRoadResults. VarGet (1er appel) rend le record (images, chocs) donné par l'hôte ;
//   DetermineCyclingRoadResults écrit {STR_VAR_1} (« N fois »), {STR_VAR_2} (« NN.NN s ») et la note dans VAR_RESULT.
//   Les numéros des 3 variables du record sont ceux que la ROM demande (ordre des appels : images bas, haut, chocs).
import { Cpu, Memory } from '@shared/thumb'
import { EM_SPECIAL_ONLY } from '@shared/specialMap'
import { GRID_SPECIALS, MAUVILLE_GYM_SPECIALS, PETALBURG_GYM_SPECIALS } from '@shared/mauville'
import type { Reader } from './gbaMaps'
import { chr } from './gbaText'
import { activeReader, firstBl, specialFunc } from './romSpecials'

const BASE = 0x08000000
const MAP_OFFSET = 7 // bord ajouté autour de la carte dans la grille du jeu (gBackupMapLayout)
const GET_PROBE = MAUVILLE_GYM_SPECIALS[0] // SetDefaultBarriers : 1er appel = MapGridGetMetatileIdAt
const SET_PROBE = MAUVILLE_GYM_SPECIALS[1] // PressSwitch : 1er appel = MapGridSetMetatileIdAt
const VAR_PROBE = EM_SPECIAL_ONLY + 214 // InitBirchState : 1er appel = GetVarPointer
const CYCLING_RECORD = EM_SPECIAL_ONLY + 228
const VAR_RESULT = 0x800d

export interface Grid {
  width: number
  height: number
  blocks: number[] // numéro de bloc de chaque case (10 bits)
}

export interface MetaSet {
  x: number
  y: number
  id: number
  imp: boolean // collision forcée (MAPGRID_IMPASSABLE)
}

// Adresse d'une variable spéciale (0x8000+) : GetVarPointer de la ROM exécuté tel quel.
function specialVarAddr(r: Reader, mem: Memory, v: number): number | null {
  const f = specialFunc(r, VAR_PROBE)
  const getVarPointer = f === null ? null : firstBl(r, f)
  if (getVarPointer === null) return null
  const a = new Cpu(mem).call(getVarPointer + 1, [v], 2000)
  return a >>> 24 === 2 || a >>> 24 === 3 ? a : null
}

// Exécute un special de l'arène de Voltère sur la grille ; renvoie les blocs posés, dans l'ordre.
export function runGridSpecial(r: Reader, id: number, grid: Grid, v8004: number): MetaSet[] | null {
  if (!GRID_SPECIALS.includes(id)) return null
  const f = specialFunc(r, id === PETALBURG_GYM_SPECIALS[0] ? PETALBURG_GYM_SPECIALS[1] : id) // EM148 = une tâche d'animation : on rejoue l'état final (EM149)
  const gf = specialFunc(r, GET_PROBE)
  const sf = specialFunc(r, SET_PROBE)
  const get = gf === null ? null : firstBl(r, gf)
  const set = sf === null ? null : firstBl(r, sf)
  if (f === null || get === null || set === null || get === set) return null
  const mem = new Memory(new Uint8Array(r.rom))
  const v4 = specialVarAddr(r, mem, 0x8004)
  if (v4 === null) return null
  mem.w16(v4, v8004)
  const blocks = grid.blocks.slice()
  const out: MetaSet[] = []
  const cpu = new Cpu(mem)
  cpu.hook = (addr, c) => {
    const x = c.r[0] - MAP_OFFSET
    const y = c.r[1] - MAP_OFFSET
    const inside = x >= 0 && y >= 0 && x < grid.width && y < grid.height
    if (addr === get) {
      c.r[0] = inside ? blocks[y * grid.width + x] & 0x3ff : 0
      return true
    }
    if (addr === set) {
      const v = c.r[2] & 0xffff
      if (inside) {
        blocks[y * grid.width + x] = v & 0x3ff
        out.push({ x, y, id: v & 0x3ff, imp: (v & 0xc00) !== 0 })
      }
      return true
    }
    return false
  }
  cpu.call(f + BASE + 1, [], 400000)
  return out
}

export async function gridSpecial(id: number, grid: Grid, v8004: number): Promise<MetaSet[] | null> {
  const r = await activeReader()
  if (!r) return null
  try {
    return runGridSpecial(r, id, grid, v8004)
  } catch {
    return null
  }
}

// Blocs de la carte (grille de l'en-tête : largeur, hauteur, bordure, cases u16).
export function layoutBlocks(r: Reader, header: number): Grid {
  const layout = r.off(r.u32(header))
  const width = r.u32(layout)
  const height = r.u32(layout + 4)
  const map = r.off(r.u32(layout + 12))
  return { width, height, blocks: Array.from({ length: width * height }, (_, i) => r.u16(map + i * 2) & 0x3ff) }
}

// Tous les blocs que les specials de l'arène peuvent poser sur cette carte (à dessiner dans le cache) : états atteints
// depuis la grille de départ par les specials et par les setmetatile des scripts (`scripted`), quelques tours.
export function gridSpecialIds(r: Reader, header: number, scripted: MetaSet[]): number[] {
  const start = layoutBlocks(r, header)
  const ids = new Set<number>()
  const seen = new Set<string>()
  let states = [start.blocks]
  for (let round = 0; round < 3 && states.length; round++) {
    const next: number[][] = []
    const push = (b: number[]): void => {
      const k = b.join(',')
      if (seen.has(k) || seen.size > 200) return
      seen.add(k)
      next.push(b)
    }
    for (const b of states) {
      const g = { ...start, blocks: b }
      for (const id of GRID_SPECIALS.filter((s) => s !== PETALBURG_GYM_SPECIALS[0]))
        for (let v = 0; v < 9; v++) {
          const sets = runGridSpecial(r, id, g, v) ?? []
          const nb = b.slice()
          for (const s of sets) {
            ids.add(s.id)
            nb[s.y * g.width + s.x] = s.id
          }
          push(nb)
        }
      const nb = b.slice()
      for (const s of scripted) if (s.x < g.width && s.y < g.height) nb[s.y * g.width + s.x] = s.id
      push(nb)
    }
    states = next
  }
  return [...ids]
}

export interface CyclingResults {
  result: number // note 0-10 (VAR_RESULT)
  str1: string // chocs
  str2: string // temps
  vars: [number, number, number] // variables du record : images (bas, haut), chocs
}

// Texte du jeu dans la RAM émulée (jusqu'à 0xFF).
function ramText(mem: Memory, a: number): string {
  let s = ''
  for (let i = 0; i < 64; i++) {
    const b = mem.r8(a + i)
    if (b === 0xff) break
    s += chr(b) ?? ''
  }
  return s
}

// Résultat de la Piste Cyclable pour `frames` images et `collisions` chocs (textes et note de la ROM).
export function runCyclingResults(r: Reader, frames: number, collisions: number): CyclingResults | null {
  const f = specialFunc(r, CYCLING_RECORD)
  const varGet = f === null ? null : firstBl(r, f)
  if (f === null || varGet === null) return null
  const mem = new Memory(new Uint8Array(r.rom))
  const res = specialVarAddr(r, mem, VAR_RESULT)
  if (res === null) return null
  const asked: number[] = []
  const answers = [frames & 0xffff, (frames >>> 16) & 0xffff, Math.min(collisions, 0xffff)]
  const cpu = new Cpu(mem)
  cpu.hook = (addr, c) => {
    if (addr !== varGet) return false
    asked.push(c.r[0])
    c.r[0] = answers[asked.length - 1] ?? 0
    return true
  }
  // octets écrits dans l'EWRAM (hors VAR_RESULT) : les deux tampons de texte, dans l'ordre d'écriture
  const writes: number[] = []
  const w8 = mem.w8.bind(mem)
  mem.w8 = (a: number, v: number): void => {
    if (a >>> 24 === 2 && (a < res || a > res + 1)) writes.push(a)
    w8(a, v)
  }
  mem.w16(res, 0xffff)
  cpu.call(f + BASE + 1, [], 400000)
  if (asked.length !== 3 || asked.some((v) => v < 0x4000 || v >= 0x4100)) return null
  // 1er octet écrit = début de {STR_VAR_1} (nombre aligné à gauche) ; 1re écriture loin de lui = début de {STR_VAR_2}
  const s1 = writes[0]
  const s2 = writes.find((a) => a < s1 || a >= s1 + 0x40)
  if (s1 === undefined || s2 === undefined) return null
  return { result: mem.r16(res), str1: ramText(mem, s1), str2: ramText(mem, s2), vars: [asked[0], asked[1], asked[2]] }
}

export async function cyclingResults(frames: number, collisions: number): Promise<CyclingResults | null> {
  const r = await activeReader()
  if (!r) return null
  try {
    return runCyclingResults(r, frames, collisions)
  } catch {
    return null
  }
}

// EM232 UpdateCyclingRoadState (script d'arrivée de la Route 110) : sauf en venant de l'entrée nord de la Piste Cyclable
// (gLastUsedWarp comparé dans la fonction), un défi commencé (état 2 ou 3) repart à 0. La carte d'où l'on vient est posée
// dans les mots EWRAM du pool de la fonction (gLastUsedWarp : groupe puis numéro), GetVarPointer rend une case par variable.
export function runCyclingRoadState(r: Reader, from: { group: number; index: number }, vars: Record<number, number>): Record<number, number> | null {
  const f = specialFunc(r, EM_SPECIAL_ONLY + 232)
  const probe = specialFunc(r, VAR_PROBE)
  const getVarPointer = probe === null ? null : firstBl(r, probe)
  if (f === null || getVarPointer === null) return null
  const mem = new Memory(new Uint8Array(r.rom))
  for (let o = f & ~3; o < f + 0x60; o += 4) {
    const w = r.u32(o)
    if (w >>> 24 === 2 && !(w & 1)) {
      mem.w8(w, from.group)
      mem.w8(w + 1, from.index)
    }
  }
  const cells = new Map<number, number>()
  let bad = false
  const cpu = new Cpu(mem)
  cpu.hook = (addr, c) => {
    if (addr !== getVarPointer) return false
    const v = c.r[0]
    if (v < 0x4000 || v >= 0x4100) bad = true
    let a = cells.get(v)
    if (a === undefined) {
      a = 0x02031000 + cells.size * 2
      cells.set(v, a)
      mem.w16(a, vars[v] ?? 0)
    }
    c.r[0] = a
    return true
  }
  cpu.call(f + BASE + 1, [], 20000)
  if (bad) return null
  const out: Record<number, number> = {}
  for (const [v, a] of cells) if (mem.r16(a) !== (vars[v] ?? 0)) out[v] = mem.r16(a)
  return out
}

export async function cyclingRoadState(from: { group: number; index: number }, vars: Record<number, number>): Promise<Record<number, number> | null> {
  const r = await activeReader()
  if (!r) return null
  try {
    return runCyclingRoadState(r, from, vars)
  } catch {
    return null
  }
}
