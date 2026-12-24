// Créatures errantes de Sinnoh : elles changent de route avec le joueur. Les routes et leurs voisines sont lues
// dans le code de la ROM DS (retrouvées par leur forme, aucune adresse en dur).
import type { StoredMon } from './mon'

const COUNT = 29 // routes et abords parcourus
const ROW = 12 // (nombre de voisines, 5 rangs)

export interface RoamTables {
  zones: number[] // zone de chaque route
  near: number[][] // rangs des routes voisines
}

interface Code {
  length: number
  readUInt16LE(at: number): number
  readUInt32LE(at: number): number
}

export function findRoamTables(code: Code, zoneCount: number): RoamTables | null {
  for (let o = 0; o + COUNT * (4 + ROW) <= code.length; o += 4) {
    const near: number[][] = []
    for (let r = 0; r < COUNT; r++) {
      const at = o + COUNT * 4 + r * ROW
      const n = code.readUInt16LE(at)
      if (n < 1 || n > 5) break
      const list = Array.from({ length: n }, (_, i) => code.readUInt16LE(at + 2 + i * 2))
      if (list.some((v) => v >= COUNT || v === r)) break
      near.push(list)
    }
    if (near.length < COUNT) continue
    const zones = Array.from({ length: COUNT }, (_, i) => code.readUInt32LE(o + i * 4))
    if (zones.every((z) => z > 0 && z < zoneCount) && new Set(zones).size === COUNT) return { zones, near }
  }
  return null
}

// Numéro donné par le script -> créature et niveau
export const SINNOH_ROAMERS: Record<number, [species: number, level: number]> = {
  0: [481, 50], 1: [488, 50], 2: [491, 40], 3: [146, 60], 4: [145, 60], 5: [144, 60]
}

export interface SinnohRoam {
  here: number // zone du joueur
  prev: number // zone qu'il vient de quitter : aucune créature n'y entre
  mons: Record<number, { at: number; mon?: StoredMon }> // par numéro ; at = rang de la route
}

export const emptyRoam = (): SinnohRoam => ({ here: 0, prev: 0, mons: {} })

const pick = (n: number, rnd: () => number): number => Math.min(n - 1, Math.floor(rnd() * n))

/** N'importe quelle route, sauf la sienne et celle que le joueur vient de quitter. */
export function roamFar(t: RoamTables, at: number, prev: number, rnd: () => number = Math.random): number {
  const all = t.zones.map((_, i) => i).filter((i) => i !== at && t.zones[i] !== prev)
  return all[pick(all.length, rnd)]
}

/** À chaque changement de zone : 1 fois sur 16 loin, sinon une voisine. */
export function roamStep(t: RoamTables, at: number, prev: number, rnd: () => number = Math.random): number {
  if (pick(16, rnd) === 0) return roamFar(t, at, prev, rnd)
  const near = (t.near[at] ?? []).filter((i) => t.zones[i] !== prev)
  return near.length ? near[pick(near.length, rnd)] : roamFar(t, at, prev, rnd)
}

export function roamEnter(t: RoamTables, r: SinnohRoam, zone: number, rnd: () => number = Math.random): void {
  if (zone === r.here) return
  r.prev = r.here
  r.here = zone
  for (const m of Object.values(r.mons)) m.at = roamStep(t, m.at, r.prev, rnd)
}
