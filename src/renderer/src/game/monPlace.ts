// Place et taille d'un monstre dans la scène de combat 240x112 : positions de la GBA, ou celles de la DS
// quand les images de Blanc 2 sont choisies pour tous.
import type { BattleSprites } from '@shared/battle'
import { dsSceneGround, dsSceneScale } from '@shared/dsStage'

export const SINGLE_POS = { player: { x: 72, y: 80 }, foe: { x: 176, y: 40 } } as const
// Combat double : centre avant le décalage vertical de l'espèce. RECONSTITUTION d'après le jeu d'origine
// (table des positions de combat double non retrouvée dans la ROM FR : à vérifier à l'œil).
export const DOUBLE_POS = {
  player: [{ x: 32, y: 80 }, { x: 90, y: 88 }],
  foe: [{ x: 200, y: 40 }, { x: 152, y: 32 }]
} as const
export const DEFAULT_FRONT_Y = 8
export const DEFAULT_BACK_Y = 10

type Side = 0 | 1 // 0 = de dos (joueur), 1 = de face (adversaire)

export const puppetOf = (s: BattleSprites, side: Side): BattleSprites['frontPuppet'] => (side === 0 ? s.backPuppet : s.frontPuppet)
const artSize = (s: BattleSprites, side: Side): number => (side === 0 ? s.backSize : s.frontSize) ?? 64

// Côté de l'image, en pixels de la scène.
export function picSize(s: BattleSprites, side: Side, slot: Side = 0, doubles = false): number {
  return artSize(s, side) * (puppetOf(s, side) ? dsSceneScale(side, slot, doubles) : 1)
}

// Centre de l'image.
export function monCenter(s: BattleSprites, side: Side, slot: Side = 0, doubles = false): { x: number; y: number } {
  const ds = puppetOf(s, side)
  if (ds) {
    const g = dsSceneGround(side, slot, doubles)
    const k = dsSceneScale(side, slot, doubles)
    const half = artSize(s, side) / 2
    return { x: g.x + (half - ds.x) * k, y: g.y + (half - ds.y) * k }
  }
  const key = side === 0 ? 'player' : 'foe'
  const p = doubles ? DOUBLE_POS[key][slot] : SINGLE_POS[key]
  return { x: p.x, y: p.y + (side === 0 ? s.backY ?? DEFAULT_BACK_Y : s.frontY ?? DEFAULT_FRONT_Y) }
}
