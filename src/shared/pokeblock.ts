// Blocs du Coffret (Émeraude) : logique pure, le hasard est injecté. Règles de la console (tables de la ROM vérifiées par
// src/main/romPokeblock.test.ts sur les deux ROM Émeraude) :
// - 40 blocs au plus ; 14 couleurs ; cinq saveurs (piquant, sec, sucré, amer, acide) et une douceur ;
// - mélange : somme des baies, chaque saveur diminuée de la suivante, tours par minute, couleur selon les saveurs restantes ;
// - donner un bloc : conditions du monstre (+ les saveurs, plus ou moins selon la nature), lustre plein = refus.
import type { Rng } from './catch'
import { blockGain, compatTable, type Pokeblock } from './safariEm'

export type { Pokeblock }

export const BLOCK_MAX = 40
export const BEAUTY_EVO = 170 // Beauté exigée par l'évolution de Barpau (table d'évolution de la ROM : octets vérifiés par le test)
export const MAX_CONDITION = 255
export const MAX_SHEEN = 255
export const FEEL_SHOWN_MAX = 99 // douceur affichée au plus

// Couleurs dans l'ordre de la table de noms de la ROM (0 = case vide)
export const COLOR = { red: 1, blue: 2, pink: 3, green: 4, yellow: 5, purple: 6, indigo: 7, brown: 8, liteBlue: 9, olive: 10, gray: 11, black: 12, white: 13, gold: 14 } as const
export const COLOR_COUNT = 14
// Teinte d'affichage par couleur (indice 1 à 14) : l'image des blocs de la ROM n'est pas reprise, la couleur est dessinée
export const COLOR_RGB = ['#000000', '#e04040', '#4070e0', '#f080b0', '#40b050', '#e8d040', '#9050c0', '#4048a0', '#8a5a30', '#70c8e8', '#8a9a30', '#9a9a9a', '#303030', '#f4f4f4', '#f0c030']

// Saveurs : piquant, sec, sucré, amer, acide. Chacune nourrit une condition de concours, dans le même ordre :
// sang-froid, beauté, grâce, intelligence, robustesse (le jeu les range dans un autre ordre, ici l'ordre des saveurs).
export const FLAVOR_COUNT = 5
export const CONDITION_KEYS = ['cool', 'beauty', 'cute', 'smart', 'tough'] as const
export type ConditionKey = (typeof CONDITION_KEYS)[number]
export type Conditions = Record<ConditionKey, number> & { sheen: number } // sheen = lustre

export const emptyConditions = (): Conditions => ({ cool: 0, beauty: 0, cute: 0, smart: 0, tough: 0, sheen: 0 })
export const conditionsOf = (mon: { cond?: Partial<Conditions> }): Conditions => ({ ...emptyConditions(), ...(mon.cond ?? {}) })

const COMPAT = compatTable() // saveur aimée (+1) / détestée (-1) par nature
export const flavorRelation = (nature: number, flavor: number): number => COMPAT[nature * FLAVOR_COUNT + flavor]

// Niveau du bloc (affiché « Niv. n ») : la plus forte saveur
export { blockGain }
export const blockLevel = (b: Pokeblock): number => Math.max(...b.flavors)
export const blockFeel = (b: Pokeblock): number => Math.min(b.feel, FEEL_SHOWN_MAX)
export const blockFlavorOf = (b: Pokeblock): number => b.flavors.reduce((best, v, i) => (v > b.flavors[best] ? i : best), 0)

// Les blocs ne se rangent que s'il reste de la place
export function addBlock(list: Pokeblock[], b: Pokeblock): boolean {
  if (list.length >= BLOCK_MAX || b.color <= 0) return false
  list.push({ color: b.color, flavors: [...b.flavors] as Pokeblock['flavors'], feel: b.feel })
  return true
}

// --- Mélange (mixeur) : une baie par joueur ---
export interface BlendBerry {
  id: number // numéro de baie (1 à 43) : deux joueurs avec la même baie = bloc noir
  flavors: [number, number, number, number, number]
  smoothness: number
}

// Saveurs des blocs noirs : trois saveurs (masque de bits : piquant 1, sec 2, sucré 4, amer 8, acide 16), tirées au hasard
export const BLACK_MASKS = [0x1c, 0x16, 0x13, 0x1a, 0x19, 0x0e, 0x0d, 0x0b, 0x07, 0x15]

// Couleur d'après les saveurs restantes (aucun négatif) ; `negatives` = saveurs tombées sous zéro, `twin` = deux joueurs avec la même baie
function colorOf(f: number[], negatives: number, twin: boolean): number {
  if (f.slice(0, 5).every((v) => v === 0) || negatives > 3 || twin) return COLOR.black
  const present = f.slice(0, 5).flatMap((v, i) => (v > 0 ? [i] : []))
  if (present.length > 3) return COLOR.white
  if (present.length === 3) return COLOR.gray
  if (f.slice(0, 5).some((v) => v > 50)) return COLOR.gold
  if (present.length === 1) return [COLOR.red, COLOR.blue, COLOR.pink, COLOR.green, COLOR.yellow][present[0]]
  const main = f[present[0]] >= f[present[1]] ? present[0] : present[1]
  return [COLOR.purple, COLOR.indigo, COLOR.brown, COLOR.liteBlue, COLOR.olive][main]
}

// CalculatePokeblock : `rpm` = vitesse maximale atteinte (tours par minute). Une baie par joueur, 1 à 4 joueurs.
export function mixBlock(berries: BlendBerry[], rpm: number, rng: Rng): Pokeblock {
  const n = Math.max(1, berries.length)
  const s = [0, 0, 0, 0, 0, 0]
  for (const b of berries) {
    for (let i = 0; i < 5; i++) s[i] += b.flavors[i]
    s[5] += b.smoothness
  }
  // chaque saveur moins la suivante (la dernière moins la première) : les saveurs fortes ressortent
  const first = s[0]
  for (let i = 0; i < 4; i++) s[i] -= s[i + 1]
  s[4] -= first
  let negatives = 0
  for (let i = 0; i < 5; i++) {
    if (s[i] < 0) {
      s[i] = 0
      negatives++
    }
  }
  for (let i = 0; i < 5; i++) if (s[i] > 0) s[i] = s[i] < negatives ? 0 : s[i] - negatives
  const factor = Math.floor(rpm / 333) + 100
  for (let i = 0; i < 5; i++) {
    const tenths = Math.floor((s[i] * factor) / 10) // divisions entières de la ROM : le reste de ce quotient par 10 arrondit
    s[i] = Math.floor(tenths / 10) + (tenths % 10 > 4 ? 1 : 0)
  }
  const twin = berries.some((a, i) => berries.some((b, j) => i !== j && a.id === b.id))
  const color = colorOf(s, negatives, twin)
  s[5] = Math.max(0, Math.floor(s[5] / n) - n)
  if (color === COLOR.black) {
    const mask = BLACK_MASKS[Math.floor(rng() * BLACK_MASKS.length)]
    for (let i = 0; i < 5; i++) s[i] = (mask >> i) & 1 ? 2 : 0
  }
  const c = s.map((v) => Math.min(255, v))
  return { color, flavors: [c[0], c[1], c[2], c[3], c[4]], feel: c[5] }
}

// --- Donner un bloc à un monstre ---
export interface GiveResult {
  refused: boolean // lustre plein : « il ne mangera plus »
  gain: number // > 0 : il adore, < 0 : il déteste, 0 : indifférent
  conditions: Conditions
  changes: Record<ConditionKey, number> // variation de chaque condition
}

// AddPokeblockToConditions + CalculatePokeblockEffectiveness : les saveurs s'ajoutent aux conditions ; si la nature aime (ou déteste)
// une saveur, le bonus (ou le malus) est augmenté d'un dixième arrondi.
export function giveBlock(cond: Conditions, nature: number, b: Pokeblock): GiveResult {
  const none = { cool: 0, beauty: 0, cute: 0, smart: 0, tough: 0 }
  const gain = blockGain(nature, b)
  if (cond.sheen >= MAX_SHEEN) return { refused: true, gain, conditions: { ...cond }, changes: none }
  const dir = gain > 0 ? 1 : gain < 0 ? -1 : 0
  const out: Conditions = { ...cond }
  const changes = { ...none }
  CONDITION_KEYS.forEach((key, i) => {
    let boost = b.flavors[i]
    if (dir !== 0) {
      let tenth = Math.trunc(boost / 10)
      if (boost % 10 >= 5) tenth++
      const rel = flavorRelation(nature, i)
      if (rel === dir) boost += tenth * rel
    }
    const v = Math.max(0, Math.min(MAX_CONDITION, cond[key] + boost))
    changes[key] = v - cond[key]
    out[key] = v
  })
  out.sheen = Math.min(MAX_SHEEN, cond.sheen + b.feel)
  return { refused: false, gain, conditions: out, changes }
}

