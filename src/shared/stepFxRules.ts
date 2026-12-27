// Effets de terrain sous les personnages (herbes, sable, eau...) : numéros des images (table des objets d'effets de la
// ROM), séquences, et « quel comportement de case déclenche quoi » (numéros communs, shared/gameProfile).
import { EM_ONLY } from './gameProfile'
import { DS_SWAMP_GRASS } from './sinnohField'

export const FXO = {
  shadowM: 1, shadowL: 2, tallGrass: 4, ripple: 5, ash: 6, dust: 9, jumpTallGrass: 10, sandPrints: 11, bigSplash: 12,
  splash: 13, smallSplash: 14, longGrass: 15, jumpLongGrass: 16, deepPrints: 23, treeDisguise: 24, rockDisguise: 25,
  bikeTracks: 27, sandDisguise: 28, sandPile: 29, shortGrass: 30, hotSprings: 31, ashPuff: 32, bubbles: 34, sparkle: 35
} as const

export const SNOW_PRINTS = 101 // Sinnoh : traces de pas et de vélo dans la neige
export const SNOW_TRACKS = 102
export const GRASS_DISGUISE = 100 // Sinnoh seulement : butte d'herbe
export const SWAMP_GRASS = 103 // Sinnoh et Johto : herbe des marais

export interface StepFxFrame {
  f: number // image de la planche
  d: number // durée (images GBA)
  h?: boolean // retournée à l'horizontale
  v?: boolean // à la verticale
}
export interface StepFxSheet {
  w: number
  h: number
  n: number
  anims: StepFxFrame[][]
}
export interface ReflectMask {
  masks: number[][] // 16 lignes de 16 bits (bit 0 = à gauche) : pixels vides des couches hautes
  cells: number[] // couples case, masque
}
export interface StepFxReflect {
  luts: { from: number[]; to: number[] }[] // couleurs d'un personnage -> couleurs de son reflet (RVB 24 bits)
  of: Record<number, number> // objet d'événement -> place dans luts
  wave: number[] // largeur du reflet dans l'eau, image par image (256 = normale)
}
export interface StepFxMeta {
  reflect?: StepFxReflect
  puddleSe?: number | null // bruit des flaques
  longCover?: number // pixels du bas cachés dans les très hautes herbes (absent : 16)
  // DS : l'herbe est une plaque debout au sud de la case, donc toujours devant qui s'y tient. `down` : pixels dont
  // l'image descend sous la case ; `depth` : jusqu'où (sous la case) on reste derrière elle.
  billboard?: { down: number; depth: number }
  // DS, herbe des marais : sa plaque est posée juste derrière le personnage ; `down` peut être négatif
  swamp?: { down: number }
  sheets: Record<number, StepFxSheet>
  bikeTurns: number[] | null // [sens d'avant][sens] (bas, haut, gauche, droite) -> séquence des traces de vélo (lue dans la ROM)
}

// Image à l'instant t (images GBA) d'une séquence jouée une fois ; done : finie (on reste sur la dernière).
export function fxFrameAt(anim: StepFxFrame[], t: number): { frame: StepFxFrame; index: number; done: boolean } {
  let left = t
  for (let i = 0; i < anim.length; i++) {
    if (left < anim[i].d) return { frame: anim[i], index: i, done: false }
    left -= anim[i].d
  }
  return { frame: anim[anim.length - 1], index: anim.length - 1, done: true }
}

export const animLength = (anim: StepFxFrame[]): number => anim.reduce((n, a) => n + a.d, 0)

export const LONG_GRASS = EM_ONLY | 0x03
const DEEP_SAND = EM_ONLY | 0x06
const SHORT_GRASS = EM_ONLY | 0x07
const ASH_GRASS = EM_ONLY | 0x24
const FOOTPRINTS = EM_ONLY | 0x25

export const isTallGrass = (b: number): boolean => b === 0x02 || b === 0xd1 // 0xd1 : herbes de la Piste Cyclable (Rouge Feu)
export const isLongGrass = (b: number): boolean => b === LONG_GRASS
export const isSwampGrass = (b: number): boolean => b === DS_SWAMP_GRASS
export const isDeepSand = (b: number): boolean => b === DEEP_SAND
export const isSand = (b: number): boolean => b === 0x21 || b === 0x2b || b === FOOTPRINTS // 0x2b : sable de grotte (Rouge Feu)
export const isShortGrass = (b: number): boolean => b === SHORT_GRASS
export const isAshGrass = (b: number): boolean => b === ASH_GRASS
export const isPuddle = (b: number): boolean => b === 0x16
export const isShallow = (b: number): boolean => b === 0x17
export const hasRipples = (b: number): boolean => b === 0x10 || b === 0x16 || b === (EM_ONLY | 0x14)
export const isHotSprings = (b: number): boolean => b === 0x28
export const isSeaweed = (b: number): boolean => b === 0x22
export const isIce = (b: number): boolean => b === 0x23
// cases qui renvoient un reflet : étang, flaque, eau d'Atalanopolis, eau cyclable, glace, eau sous un pont
export const isReflective = (b: number): boolean => hasRipples(b) || isIce(b) || b === 0x1a || b === 0x1b || b === (EM_ONLY | 0x1a) || b === (EM_ONLY | 0x2b)
const isSurfable = (b: number): boolean => b === 0x10 || b === 0x12 || b === 0x13 || b === 0x15 || b === 0x1a || b === 0x1b || b === (EM_ONLY | 0x14) || (b >= 0x50 && b <= 0x53)

// Cases qui ont un effet sous les pieds : leurs comportements doivent être gardés dans la carte.
export const hasStepFx = (b: number): boolean =>
  isTallGrass(b) || isSwampGrass(b) || isLongGrass(b) || isSand(b) || isDeepSand(b) || isShortGrass(b) || isShallow(b) || isHotSprings(b) || isSeaweed(b) || isAshGrass(b) || isPuddle(b) || isReflective(b)

// Pas d'ombre au saut sur les herbes, l'eau et la glace (on voit le reflet).
export const hidesShadow = (b: number): boolean => isTallGrass(b) || isSwampGrass(b) || isLongGrass(b) || isSurfable(b) || isReflective(b)

// Ce qui jaillit à la réception d'un saut : la première règle qui s'applique.
export function landingFx(b: number): 'jumpTallGrass' | 'jumpLongGrass' | 'smallSplash' | 'bigSplash' | 'dust' {
  if (isTallGrass(b)) return 'jumpTallGrass'
  if (isLongGrass(b)) return 'jumpLongGrass'
  if (isPuddle(b)) return 'smallSplash'
  if (isSurfable(b)) return 'bigSplash'
  if (isShallow(b)) return 'smallSplash'
  return 'dust'
}

// Séquence des traces de vélo : sens d'avant et sens (1 bas, 2 haut, 3 gauche, 4 droite).
export const bikeTrack = (turns: number[] | null, prev: number, dir: number): number => turns?.[(prev - 1) * 4 + dir - 1] ?? dir

// Personnages déguisés ou enterrés (type de mouvement de l'événement) : cachés jusqu'à ce qu'ils voient le joueur.
// Sinnoh : codes à part (SINNOH_HIDE + 4 x sorte + sens), butte de neige, de sable, de roche ou d'herbe.
export const SINNOH_HIDE = 0x100
export type Disguise = 'tree' | 'rock' | 'sand' | 'grass' | 'buried'
export function disguiseOf(movement: number): Disguise | null {
  if (movement >= SINNOH_HIDE && movement < SINNOH_HIDE + 16) return (['tree', 'sand', 'rock', 'grass'] as const)[(movement - SINNOH_HIDE) >> 2]
  return movement === 0x39 ? 'tree' : movement === 0x3a ? 'rock' : movement === 0x3f ? 'buried' : null
}

// Effet de script (Émeraude) : étincelle sur une case.
export const FLDEFF_SPARKLE = 54
