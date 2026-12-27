// Ancienne Arène de Flocombe (zone 114) : sept glissoires à sens unique posées sur des rails, et trois manettes qui font
// tourner des blocs (des habitants invisibles que les scripts déplacent). Debout au bout d'une glissoire, pousser dans son
// sens y monte si la manette est dans le bon état (commande 401) ; on ne s'arrête qu'en bas. La table des huit bouts
// {manette, état} se retrouve dans les modules de code par sa forme ; l'état d'une manette est la variable 0x4001 + rang,
// que son script retourne en même temps. Une glissoire sans bout commandé part de sa bordure (le grand retour en bas).
import type { CoordEvent } from '../../../shared/mapEvents'
import { ROM_BASE, type IrInstr } from '../../../shared/scriptIr'
import { unysVar } from '../../../shared/unysFlags'
import type { NdsRom } from '../ndsRom'
import { readGen5Modules } from './gen5Code'
import { readGen5Events } from './gen5Events'
import { readGen5Layers } from './gen5Land'
import { at } from './gen5RailCells'
import { readGen5RailLines } from './gen5RailFile'
import { readGen5RailZones } from './gen5Rails'
import { readGen5Scripts, type Gen5Cmd } from './gen5Scripts'
import { unysFrame, unysZones } from './unysMap'
import type { Family } from './unysOpKit'

export const ICE_GYM = 114
const SLIDES = 25300 * 0x10000 // adresses à nous, après celles des plateaux
const TOGGLE = 401
const EDGE = [0xa3, 0x28] // classes de case où l'on passe de la grille au rail
const PLAYER = 255
const FRAMES = 4 // images par case
const TILE = 16

export const unysIcirrusOps: Family = (c: Gen5Cmd, x) => {
  if (c.id !== TOGGLE) return null
  x.push(['call', ROM_BASE + SLIDES + c.args[0]])
  return 'next'
}

export interface Switch { lever: number; flipped: number }

/** Suites de 8 paires {manette 0 à 2, état 0 ou 1}, manettes croissantes et toutes présentes. */
export function findPlaces(b: Buffer): Switch[][] {
  const out: Switch[][] = []
  for (let o = 0; o + 32 <= b.length; o += 2) {
    const got: Switch[] = []
    for (let i = 0; i < 8; i++) got.push({ lever: b.readUInt16LE(o + i * 4), flipped: b.readUInt16LE(o + i * 4 + 2) })
    const ordered = got.every((p, i) => p.lever < 3 && p.flipped < 2 && p.lever >= (got[i - 1]?.lever ?? 0))
    if (ordered && new Set(got.map((p) => p.lever)).size === 3 && got[0].flipped !== got[1].flipped && got[2].flipped !== got[3].flipped) out.push(got)
  }
  return out
}

type Cell = [number, number]
export interface Slide { path: Cell[]; cells: string[] } // cases de la matrice ; path va d'un bord à l'autre

/** Les rails d'un seul tenant : les cases de passage dans l'ordre, et toutes les cases couvertes. */
function slidesOf(rom: NdsRom): Slide[] {
  const rail = readGen5RailZones(rom).find((z) => z.zone === ICE_GYM)!.rail
  const f = readGen5RailLines(rom, rail)
  const chains: number[][] = []
  f.lines.forEach((l, i) => {
    const last = chains[chains.length - 1]
    if (last && f.lines[last[last.length - 1]].to === l.from) last.push(i)
    else chains.push([i])
  })
  const cellAt = (i: number, front: number, side: number): Cell => {
    const { pos } = at(f, f.lines[i], front, side)
    return [Math.floor(pos[0] / TILE), Math.floor(pos[2] / TILE)]
  }
  return chains.map((chain) => {
    const steps: { cell: Cell; edge: boolean }[] = []
    const cells = new Set<string>()
    for (const i of chain) {
      const l = f.lines[i]
      const half = l.width >> 1
      for (let front = 0; front <= l.length; front += 0.25) for (let side = -half; side < l.width - half; side += 0.5) cells.add(cellAt(i, front, side).join())
      for (let row = 0; row < Math.min(l.rows, l.length); row++) {
        const cell = cellAt(i, row, 0)
        steps.push({ cell, edge: EDGE.includes(l.tiles[row * l.width + half] & 0xffff) })
      }
    }
    const first = steps.findIndex((s) => s.edge)
    let end = steps.length - 1
    while (end > first && !steps[end].edge) end--
    const path: Cell[] = []
    for (const { cell } of steps.slice(first, end + 1)) if (path[path.length - 1]?.join() !== cell.join()) path.push(cell)
    return { path, cells: [...cells] }
  })
}

export interface UnysIcirrus { coords: CoordEvent[]; scripts: Record<string, IrInstr[]>; blocked: number[] }

const DIRS = ['up', 'down', 'left', 'right'] as const // genre d'un déclencheur, à partir de 1

export function unysIcirrus(rom: NdsRom): UnysIcirrus {
  const frame = unysFrame(rom, ICE_GYM, 0)
  const [ox, oz] = [frame.x0 * frame.side, frame.z0 * frame.side]
  // sol de la grille seule : libre, et classe de la case
  const ground = new Map<string, { free: boolean; kind: number }>()
  for (const b of frame.blocks) {
    const layer = readGen5Layers(rom, b.land)[0] ?? []
    const n = Math.sqrt(layer.length)
    layer.forEach((t, i) => ground.set(`${b.bx * frame.side + (i % n)},${b.bz * frame.side + Math.floor(i / n)}`, { free: !t.blocked, kind: t.kind }))
  }
  const slides = slidesOf(rom)
  const found = readGen5Modules(rom).overlays.flatMap(({ data }) => findPlaces(data))
  if (found.length !== 1) throw new Error(`glissoires de l'arène : ${found.length} tables au lieu d'une`)
  const places = found[0]

  // Chaque bout commandé : le déclencheur dont le script demande ce rang
  const zone = unysZones(rom)[ICE_GYM]
  const set = readGen5Scripts(rom)
  const file = set.file(zone.scripts)!
  const cmds = [...file.commands.values()]
  const placeOf = (script: number): number | null => {
    let pc: number | undefined = file.entries[script - 1]
    for (let k = 0; k < 8 && pc !== undefined; k++) {
      const c = file.commands.get(pc)
      if (c?.id === TOGGLE) return c.args[0]
      pc = c?.next
    }
    return null
  }
  if (!cmds.some((c) => c.id === TOGGLE)) throw new Error('arène de Flocombe : scripts inattendus')

  const coords: CoordEvent[] = []
  const scripts: Record<string, IrInstr[]> = {}
  const ride = (s: Slide): IrInstr[] => s.path.slice(1).map((to, i) => ['u_slide', PLAYER, to[0], to[1], Math.max(Math.abs(to[0] - s.path[i][0]), Math.abs(to[1] - s.path[i][1])) * FRAMES])
  const commanded = new Set<Slide>()
  for (const t of readGen5Events(rom, zone).triggers) {
    const place = placeOf(t.script)
    if (place === null || t.pos.rail) continue
    const slide = slides.find((s) => s.path[0].join() === `${(t.pos as { x: number }).x},${(t.pos as { z: number }).z}`)
    const rule = places[place]
    if (!slide || !rule) throw new Error(`arène de Flocombe : bout ${place} sans glissoire`)
    commanded.add(slide)
    const go = SLIDES + 100 + place
    scripts[String(SLIDES + place)] = [['compare_var_to_value', unysVar(0x4001 + rule.lever), rule.flipped], ['goto_if', 1, ROM_BASE + go], ['return']]
    scripts[String(go)] = [...ride(slide), ['return']]
  }
  // Glissoire sans commande et avec une seule bordure de départ : on y part en poussant depuis cette bordure
  const isEdge = (c: Cell): boolean => EDGE.includes(ground.get(c.join())?.kind ?? 0)
  slides.filter((s) => !commanded.has(s) && isEdge(s.path[0]) && !isEdge(s.path[s.path.length - 1])).forEach((s, i) => {
    const [x, z] = s.path[0]
    const [dx, dz] = [s.path[1][0] - x, s.path[1][1] - z]
    const push = DIRS[Math.abs(dx) > Math.abs(dz) ? (dx < 0 ? 2 : 3) : dz < 0 ? 0 : 1]
    const key = SLIDES + 200 + i
    scripts[String(key)] = [['u_begin', ICE_GYM, ox, oz], ['lockall'], ...ride(s), ['releaseall'], ['u_finish'], ['end']]
    coords.push({ x: x - ox, y: z - oz, trigger: 0, value: 0, script: ROM_BASE + key, push })
    commanded.add(s)
  })

  // Une glissoire ne se parcourt pas à pied : ses cases sans sol sont fermées, sauf son arrivée et les rails libres
  const open = new Set(slides.filter((s) => !commanded.has(s)).flatMap((s) => s.cells))
  for (const s of commanded) open.add(s.path[s.path.length - 1].join())
  const blocked = [...new Set([...commanded].flatMap((s) => s.cells))]
    .filter((k) => !open.has(k) && !ground.get(k)?.free)
    .map((k) => k.split(',').map(Number))
    .map(([x, z]) => (z - oz) * frame.width + x - ox)
    .filter((i) => i >= 0 && i < frame.width * frame.height)
  return { coords, scripts, blocked }
}
