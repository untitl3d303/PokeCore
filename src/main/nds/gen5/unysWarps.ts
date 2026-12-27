// Passages d'Unys pour la scène de carte. Dans la ROM, le genre du passage est écrit dans sa fiche, pas dans la case :
// tapis (on sort en poussant), mur (porte, escalier, grotte : on entre en poussant), dalle (on marche dessus).
import { DYNAMIC_MAP } from '../../../shared/dynamicWarp'
import type { WarpEvent } from '../../../shared/maps'
import type { IrInstr } from '../../../shared/scriptIr'
import { sinnohMapId } from '../../../shared/sinnoh'
import type { Cell } from '../gen4/sinnohTiles'
import type { Gen5Events, Gen5GridPos, Gen5RailPos, Gen5Warp } from './gen5Events'
import { whiteZone } from './gen5Version'

const NOWHERE = 0xffff
const MAT = 1
const PAD = 5
const STEP_ON = [0, PAD, 6]
const DOOR = 0x69
const PAD_TILE = 0x67
const REACH = 3 // cases
const [FIRST_VAR, ROUND] = [0x4000, 0xff00] // une case donnée par une variable ; 65288 : la case « nulle part » des scripts
const STEP_TILE = 0x61 // sortie prise en marchant dessus, sans pas imposé à l'arrivée
// côté par où l'on ressort (1 nord, 2 sud, 3 ouest, 4 est) -> case de devant, et flèche à pousser pour entrer
const FRONT: Record<number, { dx: number; dy: number; arrow: number }> = {
  1: { dx: 0, dy: -1, arrow: 0x65 },
  2: { dx: 0, dy: 1, arrow: 0x64 },
  3: { dx: -1, dy: 0, arrow: 0x62 },
  4: { dx: 1, dy: 0, arrow: 0x63 }
}

/** Écart entre la case d'une fiche et celle d'où l'on entre : un mur qui n'est pas au nord se prend de la case de devant. */
export function warpShift(w: Gen5Warp | undefined): [number, number] {
  const front = w && !w.pos.rail && w.unk4 !== 2 && w.transition !== MAT && !STEP_ON.includes(w.transition) ? FRONT[w.unk4] : undefined
  return front ? [front.dx, front.dy] : [0, 0]
}

export interface WarpFrame {
  x0: number // coin du cadre, en cases de la matrice
  z0: number
  width: number
  height: number
  cells: Cell[] // changées sur place
  /** Position sur un rail : sa case, et le côté du monde d'un côté du rail ; null si inconnue. */
  rail?: (pos: Gen5RailPos) => { x: number; z: number; side: (railSide: number) => number } | null
}

interface Spot {
  x: number
  y: number
}

/** Toutes les cases d'un passage, celle du milieu d'abord (on y arrive). */
function spotsOf(w: Gen5Warp, f: WarpFrame): Spot[] {
  if (w.pos.rail) {
    const { front, side, frontSpan, sideSpan } = w.pos as Gen5RailPos & { frontSpan: number; sideSpan: number }
    const along = Math.max(1, frontSpan)
    const all: Spot[] = []
    for (let i = 0; i < along * Math.max(1, sideSpan); i++) {
      const at = f.rail?.({ ...w.pos, front: front + (i % along), side: side + Math.floor(i / along) })
      if (at && !all.some((s) => s.x === at.x - f.x0 && s.y === at.z - f.z0)) all.push({ x: at.x - f.x0, y: at.z - f.z0 })
    }
    return [...all.splice(all.length >> 1, 1), ...all]
  }
  const p = w.pos as Gen5GridPos & { width: number; height: number }
  const x = Math.floor(p.x / 16) - f.x0
  const y = Math.floor(p.z / 16) - f.z0
  const all = Array.from({ length: Math.max(1, p.width) * Math.max(1, p.height) }, (_, i) => ({ x: x + (i % Math.max(1, p.width)), y: y + Math.floor(i / Math.max(1, p.width)) }))
  const middle = all.splice(all.length >> 1, 1)
  return [...middle, ...all]
}

/**
 * Passages de la zone : d'abord un par fiche, dans l'ordre (le numéro d'arrivée est ce rang), puis les autres cases des
 * passages larges. Les cases changent de comportement selon le genre.
 */
export function unysWarps(events: Gen5Events, f: WarpFrame): WarpEvent[] {
  const first: WarpEvent[] = []
  const more: WarpEvent[] = []
  const inside = (s: Spot): boolean => s.x >= 0 && s.y >= 0 && s.x < f.width && s.y < f.height
  const cell = (s: Spot): Cell | undefined => (inside(s) ? f.cells[s.y * f.width + s.x] : undefined)
  const free = (c: Cell | undefined): boolean => c?.coll === 0 || c?.coll === 3
  /** Passage d'un rail : la courbe laisse parfois un bord ou deux entre lui et le sol ; on le prend depuis la 1re case libre. */
  const beside = (s: Spot, exit: number): Spot => {
    for (const side of [exit, 1, 2, 3, 4])
      for (let k = 1; k <= REACH && FRONT[side]; k++) {
        const near = { x: s.x + FRONT[side].dx * k, y: s.y + FRONT[side].dy * k }
        const c = cell(near)
        if (!free(c)) continue
        c!.attr = FRONT[side].arrow
        return near
      }
    return s
  }
  for (const w of events.warps) {
    const to = w.zone === NOWHERE || w.warp === NOWHERE ? { group: DYNAMIC_MAP, index: DYNAMIC_MAP } : sinnohMapId(whiteZone(w.zone))
    const exit = w.pos.rail ? (f.rail?.(w.pos)?.side(w.unk4) ?? w.unk4) : w.unk4
    const front = FRONT[exit]
    const onto = STEP_ON.includes(w.transition)
    const put = (s: Spot): Spot | null => {
      const c = cell(s)
      if (!c) return null
      if (onto || !front) {
        Object.assign(c, { coll: 0, ledge: 0, attr: w.transition === PAD ? PAD_TILE : STEP_TILE })
        return s
      }
      if (w.transition === MAT) {
        // tapis : on pousse dans le sens d'où l'on ne vient pas
        if (free(c)) c.attr = front.arrow
        return s
      }
      if (w.pos.rail) return beside(s, exit)
      if (exit === 2) {
        Object.assign(c, { coll: 1, ledge: 0, attr: DOOR })
        return s
      }
      // mur qui n'est pas au nord : on part de la case de devant, en poussant vers lui
      const s2 = { x: s.x + front.dx, y: s.y + front.dy }
      const c2 = cell(s2)
      if (!free(c2)) return s
      c2!.attr = front.arrow
      return s2
    }
    const spots = spotsOf(w, f)
    const done = spots.map(put)
    const at = done.find((s) => s) ?? spots[0] ?? { x: -1, y: -1 }
    first.push({ x: at.x, y: at.y, warpId: w.warp, ...to })
    for (const s of done) if (s && s !== at) more.push({ x: s.x, y: s.y, warpId: w.warp, ...to })
  }
  return [...first, ...more]
}

/** Un passage large déplacé par un script emmène toutes ses cases (`fiches` : nombre de passages dans la ROM ; les autres cases suivent). */
export function wideWarps(scripts: Record<string, IrInstr[]>, warps: WarpEvent[], fiches: number): Record<string, IrInstr[]> {
  const moved = (ins: IrInstr): IrInstr[] => {
    const [op, rank, x, z] = ins as [string, number, number, number]
    const main = op === 'u_warpat' ? warps[rank] : undefined
    if (!main || x >= FIRST_VAR && x < ROUND || z >= FIRST_VAR && z < ROUND) return [ins]
    const mates = warps.flatMap((w, k) => (k >= fiches && w.group === main.group && w.index === main.index && w.warpId === main.warpId ? [[op, k, x + w.x - main.x, z + w.y - main.y] as IrInstr] : []))
    return [ins, ...mates]
  }
  return Object.fromEntries(Object.entries(scripts).map(([at, list]) => [at, list.some((i) => i[0] === 'u_warpat') ? list.flatMap(moved) : list]))
}
