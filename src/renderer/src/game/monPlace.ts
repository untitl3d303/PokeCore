// Place et taille d'un monstre dans la scène de combat 240x112 : positions de la GBA, ou celles de la DS
// quand les images de Blanc 2 sont choisies pour tous.
import type { BattleSprites } from '@shared/battle'
import { dsSceneGround, dsSceneScale, type DsShape } from '@shared/dsStage'
import { g4Place } from '@shared/gen4Scene'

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

/** Sol du monstre dans son cadre (images DS animées), en CSS transform-origin. */
export function groundOrigin(s: BattleSprites, side: Side): string | undefined {
  const p = puppetOf(s, side)
  return p ? `${(p.x / artSize(s, side)) * 100}% ${(p.y / artSize(s, side)) * 100}%` : undefined
}

// Côté de l'image, en pixels de la scène.
export function picSize(s: BattleSprites, side: Side, slot: Side | 2 = 0, doubles: DsShape = false): number {
  return artSize(s, side) * (puppetOf(s, side) ? dsSceneScale(side, slot, doubles) : 1)
}

// Centre de l'image.
export function monCenter(s: BattleSprites, side: Side, slot: Side | 2 = 0, doubles: DsShape = false): { x: number; y: number } {
  if (s.gen4) {
    const at = g4Place(side, slot as Side, doubles === true)
    return { x: at.x, y: at.y + (side === 0 ? s.gen4.back : s.gen4.front).dy }
  }
  const ds = puppetOf(s, side)
  if (ds) {
    const g = dsSceneGround(side, slot, doubles)
    const k = dsSceneScale(side, slot, doubles)
    const half = artSize(s, side) / 2
    return { x: g.x + (half - ds.x) * k, y: g.y + (half - ds.y) * k }
  }
  if (doubles === 'triple' || doubles === 'rotation') {
    const g = dsSceneGround(side, slot, doubles)
    return { x: g.x, y: g.y - 32 }
  }
  const key = side === 0 ? 'player' : 'foe'
  const p = doubles ? DOUBLE_POS[key][slot === 1 ? 1 : 0] : SINGLE_POS[key]
  return { x: p.x, y: p.y + (side === 0 ? s.backY ?? DEFAULT_BACK_Y : s.frontY ?? DEFAULT_FRONT_Y) }
}

/** Passage scène DS -> scène GBA, par axe : x' = ax * x + bx, y' = ay * y + by. */
export interface SceneRemap {
  ax: number
  bx: number
  ay: number
  by: number
}
export const NO_REMAP: SceneRemap = { ax: 1, bx: 0, ay: 1, by: 0 }

// Droite des moindres carrés (2 points : exacte).
function fit(src: number[], dst: number[]): [number, number] {
  const n = src.length
  const ms = src.reduce((a, b) => a + b, 0) / n
  const md = dst.reduce((a, b) => a + b, 0) / n
  let num = 0
  let den = 0
  for (let i = 0; i < n; i++) (num += (src[i] - ms) * (dst[i] - md)), (den += (src[i] - ms) ** 2)
  const a = den > 0 ? num / den : 1
  return [a, md - a * ms]
}

/** Plus ancienne génération : une animation Blanc 2 vise les places DS ; on la recale sur les monstres GBA.
 *  Sol DS (dsSceneGround) -> pieds GBA : centre de la place + 32 (le décalage vertical de l'espèce compte les
 *  lignes vides sous le dessin, les pieds tombent donc toujours 32 pixels sous la place). */
export function gbaRemap(doubles: boolean, gen4 = false): SceneRemap {
  const src: { x: number; y: number }[] = []
  const dst: { x: number; y: number }[] = []
  for (const side of [0, 1] as const)
    for (const slot of doubles ? ([0, 1] as const) : ([0] as const)) {
      src.push(dsSceneGround(side, slot, doubles))
      const p = gen4 ? g4Place(side, slot, doubles) : doubles ? DOUBLE_POS[side === 0 ? 'player' : 'foe'][slot] : SINGLE_POS[side === 0 ? 'player' : 'foe']
      dst.push({ x: p.x, y: p.y + (gen4 ? 36 : 32) })
    }
  const [ax, bx] = fit(src.map((p) => p.x), dst.map((p) => p.x))
  const [ay, by] = fit(src.map((p) => p.y), dst.map((p) => p.y))
  return { ax, bx, ay, by }
}
