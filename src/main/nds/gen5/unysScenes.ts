// Ce qui déclenche les scènes d'une zone d'Unys : cases au sol et scripts de carte, au format du moteur (comme sinnohScenes).
import type { CoordEvent, MapScripts } from '../../../shared/mapEvents'
import type { Dir } from '../../../shared/movement'
import { unysVar } from '../../../shared/unysFlags'
import type { Gen5Events, Gen5MapScript, Gen5Trigger } from './gen5Events'
import { onFloor } from './unysFloors'
import type { UnysFrame } from './unysMap'

// Moments d'un script de carte
const CONDITIONS = 1
const ENTER = 2
const LOAD = 4
const VARIABLES = 0x4000
const NOTHING = 0xffff
// Genres de déclencheur : 0 en marchant dessus ; 1 à 4 en poussant dans un sens, debout dessus ; 6 et 7 ne lancent rien
const PUSH: (Dir | undefined)[] = [undefined, 'up', 'down', 'left', 'right']
const works = (t: Gen5Trigger): boolean => t.script !== NOTHING && t.type < PUSH.length

/** Scripts lancés par la carte elle-même ou par une case, à traduire. */
export const sceneScripts = (e: Gen5Events): number[] => [
  ...e.triggers.filter(works).map((t) => t.script),
  ...e.initScripts.flatMap((s) => ('conditions' in s ? s.conditions.map((c) => c.script) : [s.script]))
]

/** Scripts de carte : `load` avant les habitants, `transition` après. Celui du retour après un combat (3) est appelé par les scripts eux-mêmes (unysScripts). */
export function unysMapScripts(list: Gen5MapScript[], entry: (id: number) => number): MapScripts {
  const at = (type: number): number | undefined => {
    const found = list.find((s) => s.type === type && 'script' in s)
    return found && 'script' in found ? entry(found.script) || undefined : undefined
  }
  const frame = list.flatMap((s) => (s.type === CONDITIONS && 'conditions' in s ? s.conditions : [])).flatMap((c) => {
    const script = entry(c.script)
    return script && c.value < VARIABLES ? [{ var: unysVar(c.variable), value: c.value, script }] : []
  })
  return { load: at(ENTER), transition: at(LOAD), frame, warp: [] }
}

/** Cases (absolues) d'un déclencheur : son rectangle, ou le morceau de rail qu'il couvre. */
function cellsOf(t: Gen5Trigger, frame: UnysFrame): { x: number; z: number }[] {
  const out: { x: number; z: number }[] = []
  const p = t.pos
  if (!p.rail) {
    for (let dz = 0; dz < p.height; dz++) for (let dx = 0; dx < p.width; dx++) out.push({ x: p.x + dx, z: p.z + dz })
    return out
  }
  for (let f = 0; f < Math.max(1, p.frontSpan); f++)
    for (let s = 0; s < Math.max(1, p.sideSpan); s++) {
      const c = frame.rails?.place({ rail: true, component: p.component, front: p.front + f, side: p.side + s })
      if (c) out.push({ x: c.x, z: c.z })
    }
  return out
}

/** Déclencheurs -> une fiche par case de la carte. */
export function unysCoords(all: Gen5Trigger[], frame: UnysFrame, entry: (id: number) => number, zone = frame.zone.id): CoordEvent[] {
  const triggers = all.filter((t) => t.pos.rail || onFloor(zone, t.pos.y / 16))
  const out: CoordEvent[] = []
  for (const t of triggers) {
    const script = works(t) ? entry(t.script) : 0
    if (!script) continue
    const push = PUSH[t.type]
    const seen = new Set<string>()
    for (const c of cellsOf(t, frame)) {
      const x = c.x - frame.x0 * frame.side
      const y = c.z - frame.z0 * frame.side
      if (x < 0 || y < 0 || x >= frame.width || y >= frame.height || seen.has(`${x},${y}`)) continue
      seen.add(`${x},${y}`)
      out.push({ x, y, trigger: unysVar(t.variable), value: t.value, script, ...(push ? { push } : {}) })
    }
  }
  return out
}
