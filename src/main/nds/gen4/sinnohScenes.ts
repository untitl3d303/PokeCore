// Ce qui déclenche les scènes d'une zone DS : cases déclencheurs et scripts d'arrivée (fichier désigné par l'en-tête).
import type { CoordEvent, MapScripts } from '../../../shared/mapEvents'
import { sinnohVar } from '../../../shared/sinnohFlags'
import type { Trigger } from './gen4Events'

// Types d'un script d'arrivée
const FRAME = 1 // à chaque image : le premier dont la variable vaut la valeur
const TRANSITION = 2 // à l'entrée sur la carte
const RESUME = 3 // carte affichée (retour d'un combat...)
const LOAD = 4 // carte chargée

export interface InitScripts {
  transition?: number
  load?: number
  resume?: number
  frame: { variable: number; value: number; script: number }[] // value >= 0x4000 : une autre variable
}

/** Entrées de 5 octets (type, puis script u16 ou décalage u32 vers la table « à chaque image »), fin à 0. */
export function parseInitScripts(b: Buffer): InitScripts {
  const out: InitScripts = { frame: [] }
  for (let o = 0; o + 5 <= b.length && b[o] !== 0; o += 5) {
    const type = b[o]
    if (type === FRAME) {
      for (let p = o + 5 + b.readUInt32LE(o + 1); p + 6 <= b.length && b.readUInt16LE(p) !== 0; p += 6)
        out.frame.push({ variable: b.readUInt16LE(p), value: b.readUInt16LE(p + 2), script: b.readUInt16LE(p + 4) })
    } else if (type === TRANSITION) out.transition ??= b.readUInt16LE(o + 1)
    else if (type === LOAD) out.load ??= b.readUInt16LE(o + 1)
    else if (type === RESUME) out.resume ??= b.readUInt16LE(o + 1)
    else throw new Error(`script d'arrivée de type ${type}`)
  }
  return out
}

export const initIds = (i: InitScripts): number[] => [i.transition, i.load, i.resume, ...i.frame.map((f) => f.script)].filter((n): n is number => n !== undefined)

/** Scripts de carte au format du moteur. Le moteur joue load, transition puis resume : la DS joue « entrée » avant « chargement ». */
export function mapScriptsOf(i: InitScripts, entry: (id: number) => number): MapScripts {
  const at = (id: number | undefined): number | undefined => (id === undefined ? undefined : entry(id) || undefined)
  const frame = i.frame.flatMap((f) => {
    const script = entry(f.script)
    return script && f.value < 0x4000 ? [{ var: sinnohVar(f.variable), value: f.value, script }] : []
  })
  return { load: at(i.transition), transition: at(i.load), resume: at(i.resume), frame, warp: [] }
}

/** Rectangles de déclenchement -> une case déclencheur par case de la carte. */
export function coordsOf(triggers: Trigger[], origin: { x: number; z: number }, size: { width: number; height: number }, entry: (id: number) => number): CoordEvent[] {
  const out: CoordEvent[] = []
  for (const t of triggers) {
    const script = entry(t.script)
    if (!script) continue
    for (let dz = 0; dz < t.length; dz++)
      for (let dx = 0; dx < t.width; dx++) {
        const x = t.x - origin.x + dx
        const y = t.z - origin.z + dz
        if (x >= 0 && y >= 0 && x < size.width && y < size.height) out.push({ x, y, trigger: sinnohVar(t.variable), value: t.value, script })
      }
  }
  return out
}
