// Créatures errantes de HeartGold (deux à Johto, une ou deux à Kanto) : routes et voisinages lus dans le code de la ROM
// (retrouvés par leur forme, aucune adresse en dur). Tirages et proportions : supposés d'après le jeu d'origine.
import type { StoredMon } from './mon'
import { sinnohVar } from './sinnohFlags'

export const JOHTO_ROAM_COUNT = 41 // routes parcourues (Johto puis Kanto)
const JOHTO_ROUTES = 16
const ROW = 14 // (nombre de voisines, 6 rangs)

// numéro donné par le script -> créature et niveau (supposés)
export const JOHTO_ROAMERS: [species: number, level: number][] = [[243, 40], [244, 40], [380, 35], [381, 35]]
/** Variables du script (une par créature) : 1 capturée, 2 vaincue (relâchée après la Ligue) ; valeurs supposées. */
export const JOHTO_ROAM_VAR = sinnohVar(0x4045)

export interface JohtoRoamTables {
  zones: number[] // zone de chaque route
  near: number[][] // rangs des routes voisines
}

export interface JohtoRoam {
  last: [here: number, before: number] // zones du joueur
  mons: Record<number, { at: number; mon?: StoredMon; gone?: 1 | 2 }> // par numéro ; at = rang de la route
}

export const emptyJohtoRoam = (): JohtoRoam => ({ last: [0, 0], mons: {} })

interface Code {
  length: number
  readUInt16LE(at: number): number
  readUInt32LE(at: number): number
}

function rows(code: Code, o: number): number[][] | null {
  const near: number[][] = []
  for (let r = 0; r < JOHTO_ROAM_COUNT; r++) {
    const at = o + r * ROW
    const n = code.readUInt16LE(at)
    if (n < 1 || n > 6) return null
    const list: number[] = []
    for (let i = 0; i < n; i++) {
      const v = code.readUInt16LE(at + 2 + i * 2)
      if (v >= JOHTO_ROAM_COUNT || v === r || v < JOHTO_ROUTES !== r < JOHTO_ROUTES) return null
      list.push(v)
    }
    near.push(list)
  }
  return near
}

export function findJohtoRoamTables(code: Code, zoneCount: number): JohtoRoamTables | null {
  const zonesAt = (o: number): number[] | null => {
    if (o < 0 || o + JOHTO_ROAM_COUNT * 4 > code.length) return null
    const z = Array.from({ length: JOHTO_ROAM_COUNT }, (_, i) => code.readUInt32LE(o + i * 4))
    return z.every((v) => v > 0 && v < zoneCount) && new Set(z).size === JOHTO_ROAM_COUNT ? z : null
  }
  const size = JOHTO_ROAM_COUNT * ROW
  for (let o = 0; o + size <= code.length; o += 2) {
    const near = rows(code, o)
    if (!near) continue
    // la liste des routes est juste avant (ou juste après) celle des voisinages
    const after = (o + size + 3) & ~3
    for (const at of [o - 164, o - 166, o - 168, after]) {
      const zones = at % 4 === 0 ? zonesAt(at) : null
      if (zones) return { zones, near }
    }
  }
  return null
}

const pick = (n: number, rnd: () => number): number => Math.min(n - 1, Math.floor(rnd() * n))

/** Une route de sa région, ni la sienne ni celle que le joueur vient de quitter. */
export function johtoRoamFar(t: JohtoRoamTables, num: number, at: number, before: number, rnd: () => number = Math.random): number {
  const [from, to] = num < 2 ? [0, JOHTO_ROUTES] : [JOHTO_ROUTES, JOHTO_ROAM_COUNT]
  const all: number[] = []
  for (let i = from; i < to; i++) if (i !== at && t.zones[i] !== before) all.push(i)
  return all[pick(all.length, rnd)]
}

/** À chaque zone traversée à pied : 1 fois sur 16 loin, sinon une voisine. */
export function johtoRoamStep(t: JohtoRoamTables, num: number, at: number, before: number, rnd: () => number = Math.random): number {
  if (pick(16, rnd) === 0) return johtoRoamFar(t, num, at, before, rnd)
  const near = (t.near[at] ?? []).filter((i) => t.zones[i] !== before)
  return near.length ? near[pick(near.length, rnd)] : johtoRoamFar(t, num, at, before, rnd)
}

/** Changement de zone : 'walk' à pied, 'warp' par une porte (elles ne bougent pas), 'fly' en volant (tout est retiré). */
export function johtoRoamEnter(t: JohtoRoamTables, r: JohtoRoam, zone: number, how: 'walk' | 'warp' | 'fly', rnd: () => number = Math.random): void {
  if (zone !== r.last[0]) r.last = [zone, r.last[0]]
  else if (how !== 'fly') return
  if (how === 'warp') return
  for (const [key, m] of Object.entries(r.mons)) {
    if (m.gone) continue
    const num = Number(key)
    m.at = how === 'fly' ? johtoRoamFar(t, num, m.at, r.last[1], rnd) : johtoRoamStep(t, num, m.at, r.last[1], rnd)
  }
}
