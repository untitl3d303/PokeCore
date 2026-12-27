// Pêche (logique pure). Tout vient du code de la ROM Rouge Feu FR, lu avec scripts/thumbdis.mjs :
// - objets 262 CANNE, 263 SUPER CANNE, 264 MEGA CANNE : même utilisation hors combat 0x80A14E5, n° de canne
//   (octet +40 de l'objet, table des objets 0x83D3324) = 0, 1, 2 ; donnés par les scripts des PNJ (cartes 9-0, 11-8, 23-2).
// - possible si la case devant est de l'eau (0x80A1528) mais pas une cascade (comportement 0x13, 0x805A1C4).
// - tâche de pêche, table d'étapes 0x8355CBC : attente 60 images (0x805D4B4), points (0x805D4F0 / 0x805D53C),
//   touche (0x805D5C8), puis « Un monstre a mordu à l'hameçon! » et combat (0x805D72C / 0x805D788).
//   En Rouge Feu l'étape « touche » (0x805D634) saute directement au monstre pris (étape + 3) : pas de touche A à presser
//   comme dans Émeraude (les délais 36/33/30 de 0x8355D0A ne servent jamais).
// - tirage de l'emplacement : 0x8082880 (poids dans wild.ts, ROD_WEIGHTS / ROD_FIRST_SLOT).

export const ROD_ITEMS = [262, 263, 264] as const
export type Rod = 0 | 1 | 2
export const ROD_NAMES = ['old', 'good', 'super'] as const
export const WATERFALL_BEHAVIOR = 0x13

export const FISH_WAIT_FRAMES = 60 // canne sortie avant les points
export const DOT_FRAMES = 20 // un point toutes les 20 images
export const FISH_POSE_FRAMES = 12 // planche « pêche » du héros : 4 images côté, 4 haut, 4 bas (objet d'événement 4, table 0x8355C64)

export function rodOfItem(n: number | null | undefined): Rod | null {
  const i = ROD_ITEMS.indexOf(n as (typeof ROD_ITEMS)[number])
  return i < 0 ? null : (i as Rod)
}

// Nombre de points (0x805D4F0) : Random() % 10 + 4 au premier tour, plafonné à 10.
export function dotsRequired(rand: (n: number) => number): number {
  return Math.min(10, rand(10) + 4)
}

// Images avant la touche : à chaque tick de 20 images, un point est ajouté tant qu'il en manque, puis un tick de plus passe à la suite.
export function dotsFrames(dots: number): number {
  return (dots + 1) * DOT_FRAMES
}

// Touche (0x805D5C8) : pas de monstre dans l'eau de la carte -> rien ; sinon Random() & 1 = 0 -> ça mord.
export function bites(hasFish: boolean, rand: (n: number) => number): boolean {
  return hasFish && rand(2) === 0
}

// Image de la planche « pêche » (12 images, ordre vérifié sur la ROM) : côté gauche 0-3 (retournée à droite), haut 4-7, bas 8-11.
// RECONSTITUTION des enchaînements : lancer = images 0 à 3, attente = 2 / 3 en alternance, touche = 3.
export function fishFrame(dir: 'up' | 'down' | 'left' | 'right', k: number): number {
  const base = dir === 'up' ? 4 : dir === 'down' ? 8 : 0
  return base + Math.max(0, Math.min(3, k))
}

// Décalage de l'image du héros qui pêche, en pixels (AlignFishingAnimationFrames, le même dans Rouge Feu et Émeraude) :
// sans lui, il paraît une demi-case trop loin de l'eau. « côté » : vers l'eau ; haut et bas : certaines images seulement.
export function fishShift(dir: 'up' | 'down' | 'left' | 'right', frame: number): [number, number] {
  if (frame >= 1 && frame <= 3) return [dir === 'left' ? -8 : 8, 0]
  if (frame === 5) return [0, -8]
  if (frame === 10 || frame === 11) return [0, 8]
  return [0, 0]
}

export interface FishTexts {
  hooked: string // « Un monstre a mordu à l'hameçon! »
  nibble: string // « Rien de rien… »
  bite?: string // « Ça mord! » (Émeraude : texte juste avant « monstre pris » dans la ROM)
  early?: string // Platine et HeartGold : A pressée avant le « ! »
  away: string // « Il est reparti… » (jamais affiché en Rouge Feu, gardé pour les autres versions)
}

export const FISH_TEXT_FALLBACK: FishTexts = {
  hooked: "Un {#MON} a mordu à l'hameçon!",
  nibble: 'Rien de rien…',
  away: 'Il est reparti…'
}

// --- Pêche d'Émeraude (tâche de field_player_avatar.c : plusieurs tours de points, touche A pour ferrer) ---
// Tours minimum : 1 + Random() % [1, 3, 6] selon la canne ; points : Random() % 10 + 4 au 1er tour, + 1 ensuite (10 au plus) ;
// délai pour ferrer après « Ça mord » : 36 / 33 / 30 images ; nouveau tour possible : [Bonne canne 40 % puis 10 %, Super 70 % puis 30 %].
export const EM_MIN_ROUNDS = [1, 3, 6] as const
export const EM_REEL_FRAMES = [36, 33, 30] as const
export const EM_MORE_DOTS = [[0, 0], [40, 10], [70, 30]] as const
export const EM_FISH_GFX = [137, 138] as const // héros / héroïne qui pêchent (12 images : 4 côté, 4 haut, 4 bas)

export function emMinRounds(rod: Rod, rand: (n: number) => number): number {
  return 1 + rand(EM_MIN_ROUNDS[rod])
}
export function emDotsRequired(round: number, rand: (n: number) => number): number {
  return Math.min(10, rand(10) + (round === 0 ? 4 : 1))
}
// Après ferrage : nouveau tour ? (tours déjà joués, au hasard Random() % 100)
export function emMoreRounds(rod: Rod, played: number, minRounds: number, rand: (n: number) => number): boolean {
  if (played < minRounds) return true
  if (played < 2) return EM_MORE_DOTS[rod][played] > rand(100)
  return false
}
// Remontée de la canne : images dans l'ordre inverse, [image, durée en images] (côté 4 / 4 / 4 / 4, haut et bas 4 / 6 / 6 / 6).
export function putAwayAnim(dir: 'up' | 'down' | 'left' | 'right'): [number, number][] {
  const d = dir === 'up' || dir === 'down' ? [4, 6, 6, 6] : [4, 4, 4, 4]
  return [3, 2, 1, 0].map((k, i) => [fishFrame(dir, k), d[i]] as [number, number])
}

// Case où lancer la canne (CanFish 0x80A1528) : null = on peut, sinon la raison du refus. Jamais une cascade.
// En Surf : eau praticable devant. Depuis la rive : case devant praticable, de l'eau (terrain 2 ; vieux cache sans
// attributs : collision « eau »), d'une autre hauteur que le joueur, qui est à la hauteur 3.
export interface CastCell {
  coll: number
  h: number
  behavior: number
  terrain: number | undefined // absent : vieux cache
}
export function castRefusal(front: CastCell, surfing: boolean, prevElev: number, elev: number, flat = false): string | null {
  if (front.behavior === WATERFALL_BEHAVIOR) return 'cascade'
  if (surfing) return front.coll === 2 ? null : 'pas d’eau devant (Surf)'
  if (front.coll === 1) return 'case bloquée'
  if (!(front.terrain === undefined ? front.coll === 2 : front.terrain === 2)) return 'terrain pas eau'
  if (flat) return null // Sinnoh : l'eau n'a pas de hauteur à part
  const me = elev === 0 ? prevElev : elev
  return prevElev !== 3 || front.h === 0 || front.h === 15 || front.h === me ? 'hauteurs' : null
}
