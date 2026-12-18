// Parc Safari de Hoenn (logique pure ; le hasard est injecté). Règles vérifiées dans la ROM Émeraude FR / USA :
// - tables du combat (src/main/romEmerald.test.ts : retrouvées octet pour octet) ;
// - combat : BALL / POKÉBLOC / APPROCHER / FUITE, plus d'appât ni de pierre ; facteur de fuite 3 au départ ;
// - mangeoires : 10 au plus, 100 pas chacune, portée 5 cases (en Manhattan).
import type { Rng } from './catch'
import type { SafariAct } from './battle'

export const EM_SAFARI_ACTS: SafariAct[] = ['ball', 'block', 'near', 'run'] // ordre du menu (BALL, bloc / APPROCHER, FUITE)

// sPkblToEscapeFactor[nombre de lancers (0 à 4)][curieux, captivé, indifférent]
export const PKBL_ESCAPE: number[][] = [
  [0, 0, 0],
  [3, 5, 0],
  [2, 3, 0],
  [1, 2, 0],
  [1, 1, 0]
]
export const NEAR_CATCH = [4, 3, 2, 1] // facteur de capture gagné à chaque « approcher »
export const NEAR_ESCAPE = [4, 4, 4, 4] // facteur de fuite gagné à chaque « approcher »

export const FEEDER_MAX = 10
export const FEEDER_STEPS = 100
export const FEEDER_RANGE = 5
export const SAFARI_ESCAPE_START = 3

// Pokéblock (bloc) : couleur, cinq saveurs (piquant, sec, sucré, amer, acide), douceur. Rangés dans la sauvegarde.
export interface Pokeblock {
  color: number
  flavors: [number, number, number, number, number]
  feel: number
}

// Facteurs d'un combat (octets 0x7C, 0x7B, compteurs de lancers et d'approches du jeu).
export interface SafariEmState {
  catchFactor: number
  escapeFactor: number
  nearCount: number
  blockCount: number
}

export function startEm(catchRate: number): SafariEmState {
  return { catchFactor: Math.floor((catchRate * 100) / 1275), escapeFactor: SAFARI_ESCAPE_START, nearCount: 0, blockCount: 0 }
}

// APPROCHER : le monstre se capture mieux mais fuit plus ; 4e fois et suivantes : « ne peut pas s'approcher » (rien ne change).
export function goNear(s: SafariEmState): 'closer' | 'cant' {
  s.catchFactor = Math.min(20, s.catchFactor + NEAR_CATCH[s.nearCount])
  s.escapeFactor = Math.min(20, s.escapeFactor + NEAR_ESCAPE[s.nearCount])
  if (s.nearCount < 3) {
    s.nearCount++
    return 'closer'
  }
  return 'cant'
}

export type Feel = 0 | 1 | 2 // curieux (gain nul), captivé (gain positif), indifférent (gain négatif)

// Lancer d'un bloc : le facteur de fuite baisse selon le nombre de lancers et le ressenti (jamais sous 1 une fois lancé).
export function throwBlock(s: SafariEmState, feel: Feel): void {
  if (s.blockCount < 3) s.blockCount++
  if (s.escapeFactor > 1) {
    const d = PKBL_ESCAPE[s.blockCount][feel]
    s.escapeFactor = s.escapeFactor < d ? 1 : s.escapeFactor - d
  }
}

// Choix du monstre sauvage (IA) : vrai = il fuit à la fin du tour ; taux = facteur de fuite × 5 (en pour cent).
export function fleeRollEm(s: SafariEmState, rng: Rng): boolean {
  return Math.floor(rng() * 100) < s.escapeFactor * 5
}

// Saveurs aimées / détestées par une nature (table de la ROM : 25 natures × 5 saveurs). nature = 5 × (stat qui monte) + (stat qui baisse),
// stats Atq, Déf, Vit, AtqSpé, DéfSpé -> saveurs piquant, acide, sucré, sec, amer.
const FLAVOR_OF_STAT = [0, 4, 2, 1, 3]
export function compatTable(): number[] {
  const t: number[] = []
  for (let n = 0; n < 25; n++) {
    const up = Math.floor(n / 5)
    const down = n % 5
    const row = [0, 0, 0, 0, 0]
    if (up !== down) {
      row[FLAVOR_OF_STAT[up]] = 1
      row[FLAVOR_OF_STAT[down]] = -1
    }
    t.push(...row)
  }
  return t
}
const COMPAT = compatTable()

// PokeblockGetGain : somme des saveurs du bloc (celles > 0) × compatibilité de la nature.
export function blockGain(nature: number, b: Pokeblock): number {
  let total = 0
  for (let f = 0; f < 5; f++) if (b.flavors[f] > 0) total += b.flavors[f] * COMPAT[5 * nature + f]
  return total
}

export function feelOf(nature: number, b: Pokeblock): Feel {
  const g = blockGain(nature, b)
  return g === 0 ? 0 : g > 0 ? 1 : 2
}

// Mangeoires : en mémoire pendant la partie de Safari (effacées à l'entrée et à la sortie, jamais sauvegardées par le jeu).
export interface Feeder {
  map: number // numéro de carte (pas de groupe, comme la ROM)
  x: number
  y: number
  steps: number
  block: Pokeblock
}

export function feederAt(list: Feeder[], map: number, x: number, y: number): number {
  return list.findIndex((f) => f.map === map && f.x === x && f.y === y)
}

// SafariZoneActivatePokeblockFeeder : un bloc posé devant le joueur (la ROM prend la 1re place libre ; ici, la liste est bornée).
export function placeFeeder(list: Feeder[], map: number, x: number, y: number, block: Pokeblock): boolean {
  if (list.length >= FEEDER_MAX) return false
  list.push({ map, x, y, steps: FEEDER_STEPS, block })
  return true
}

// Un pas : chaque mangeoire perd un pas, la vide disparaît.
export function tickFeeders(list: Feeder[]): Feeder[] {
  return list.map((f) => ({ ...f, steps: f.steps - 1 })).filter((f) => f.steps > 0)
}

// GetPokeblockFeederWithinRange : la ROM garde x et y modifiés d'une mangeoire à l'autre (comportement conservé).
export function feederInRange(list: Feeder[], map: number, px: number, py: number): Feeder | null {
  let x = px
  let y = py
  for (const f of list) {
    if (f.map !== map) continue
    x -= f.x
    y -= f.y
    if (Math.abs(x) + Math.abs(y) <= FEEDER_RANGE) return f
  }
  return null
}

// PickWildMonNature : dans le Parc, 8 fois sur 10, un bloc à portée donne une nature qui l'aime (ordre mélangé) ; null = tirage normal.
export function feederNature(block: Pokeblock, rng: Rng): number | null {
  if (Math.floor(rng() * 100) >= 80) return null
  const n = Array.from({ length: 25 }, (_, i) => i)
  for (let i = 0; i < 24; i++) {
    for (let j = i + 1; j < 25; j++) {
      if (rng() < 0.5) [n[i], n[j]] = [n[j], n[i]]
    }
  }
  return n.find((x) => blockGain(x, block) > 0) ?? null
}

// Ordre des natures du jeu (nature = personnalité % 25).
export const NATURE_ORDER = ['Hardy', 'Lonely', 'Brave', 'Adamant', 'Naughty', 'Bold', 'Docile', 'Relaxed', 'Impish', 'Lax', 'Timid', 'Hasty', 'Serious', 'Jolly', 'Naive', 'Modest', 'Mild', 'Quiet', 'Bashful', 'Rash', 'Calm', 'Gentle', 'Sassy', 'Careful', 'Quirky']
