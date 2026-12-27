import type { Direction } from './maps'
import type { MapEvents } from './mapEvents'
import { VAR_BASE } from './scriptVm'

type Vars = Record<number, number>

const varValue = (vars: Vars, id: number): number => (id >= VAR_BASE ? vars[id] ?? 0 : id)

// Script d'une case déclencheur sous les pieds du joueur (la variable doit valoir la valeur attendue).
// Déclencheur 0 (Émeraude, TRIGGER_RUN_IMMEDIATELY) : le script tourne à chaque passage (soleil / sable de la Route 111).
export function coordScriptAt(events: MapEvents, x: number, y: number, vars: Vars): number | null {
  for (const c of events.coords) {
    if (c.x !== x || c.y !== y || c.push) continue
    if (c.trigger === 0 && c.script !== 0) return c.script
    if (c.trigger < VAR_BASE) continue
    if (varValue(vars, c.trigger) === c.value) return c.script
  }
  return null
}

// Premier script de la table « à chaque image » dont la variable vaut la valeur attendue.
export function frameScript(events: MapEvents, vars: Vars, already: Set<number>): number | null {
  for (const t of events.scripts.frame) {
    if (t.var < VAR_BASE || already.has(t.script)) continue
    if (varValue(vars, t.var) === t.value) return t.script
  }
  return null
}

export function warpScript(events: MapEvents, vars: Vars): number | null {
  for (const t of events.scripts.warp) {
    if (t.var >= VAR_BASE && varValue(vars, t.var) === t.value) return t.script
  }
  return null
}

// Types de panneau : 0 = de n'importe quel côté ; 1 = en regardant vers le haut, 2 = bas, 3 = droite, 4 = gauche.
const SIGN_FACING: Record<number, Direction> = { 1: 'up', 2: 'down', 3: 'right', 4: 'left' }

export function signScriptAt(events: MapEvents, x: number, y: number, facing: Direction): number | null {
  for (const b of events.bgs) {
    if (b.x !== x || b.y !== y || b.script === 0 || b.kind === 7) continue
    if (b.kind === 8) { if (facing === 'up') return b.script; continue } // emplacement de base secrète : de face, vers le haut
    if (b.kind === 0 || SIGN_FACING[b.kind] === facing) return b.script
  }
  return null
}

// Case météo (Émeraude) sous les pieds : événement de case sans script, son déclencheur est la météo à poser.
export function coordWeatherAt(events: MapEvents, x: number, y: number): number | null {
  for (const c of events.coords) if (c.x === x && c.y === y && c.script === 0 && c.trigger > 0) return c.trigger
  return null
}
