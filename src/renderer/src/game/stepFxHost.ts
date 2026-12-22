// Ce que les effets de terrain doivent savoir de la scène : qui marche, où, et le comportement des cases
// (la nôtre ou une voisine).
import type Phaser from 'phaser'
import { elevationAt } from '@shared/elevation'
import { ownsCell, pickNeighbor } from '@shared/mapFrame'
import { behaviorOfAttr } from '@shared/wild'
import { disguiseOf, isReflective, type ReflectMask } from '@shared/stepFxRules'
import { StepFxLayer, type FxActor } from './stepFxLayer'
import { StepFxConceal, type Hidden } from './stepFxConceal'
import type { Follower } from './follower'
import type { GhostLayer } from './ghosts'
import type { MapSceneData, NeighborView } from './MapScene'

export interface StepFxScene {
  map: MapSceneData
  player: () => { sprite: Phaser.GameObjects.Sprite; walk: { x0: number; y0: number; x1: number; y1: number; dur: number; t: number; jump: boolean } | null; elev: number; bike: boolean }
  npcs: () => { sprite: Phaser.GameObjects.Sprite; z: number; o: { localId: number; movement: number; berryTree?: number } }[]
  stills: () => { sprite: Phaser.GameObjects.Sprite; z: number }[] // habitants des cartes voisines
  follower: () => Follower | undefined
  ghosts: () => GhostLayer | undefined
}

export interface StepFx {
  sparkle(x: number, y: number): void
  reveal(localId: number): Promise<void>
  concealed(localId: number): boolean
}

type AttrMap = { width: number; wildAttr?: number[] }
const behavior = (m: AttrMap, x: number, y: number): number => behaviorOfAttr(m.wildAttr?.[y * m.width + x])

// Pixels d'une case qui laissent voir le reflet ; carte d'un ancien cache (sans relevé) : la case entière.
const indexes = new WeakMap<ReflectMask, Map<number, number>>()
function rowsOf(m: { width: number; reflect?: ReflectMask }, x: number, y: number): number[] | null {
  if (!m.reflect) return FULL
  let index = indexes.get(m.reflect)
  if (!index) {
    index = new Map()
    for (let i = 0; i < m.reflect.cells.length; i += 2) index.set(m.reflect.cells[i], m.reflect.cells[i + 1])
    indexes.set(m.reflect, index)
  }
  const k = index.get(y * m.width + x)
  return k === undefined ? null : m.reflect.masks[k]
}
const FULL = new Array<number>(16).fill(0xffff)

export function attachStepFx(scene: Phaser.Scene, s: StepFxScene): StepFx {
  const behaviorAt = (x: number, y: number): number => {
    if (ownsCell(s.map, x, y)) return behavior(s.map, x, y)
    const hit = pickNeighbor<NeighborView>(s.map.neighbors ?? [], x, y)
    return hit ? behavior(hit.nb, hit.lx, hit.ly) : 0
  }
  const hidden = (): Hidden[] => s.npcs().map((n) => ({ id: n.o.localId, movement: n.o.movement, sprite: n.sprite }))
  const conceal = new StepFxConceal(scene, hidden)

  const actors = (): FxActor[] => {
    const out: FxActor[] = []
    const add = (sprite: Phaser.GameObjects.Sprite, elev: number, extra: Partial<FxActor> = {}): void => {
      // transparent : invisible ou encore déguisé, rien ne doit le trahir
      if (sprite.active && sprite.alpha > 0) out.push({ sprite, elev, x: sprite.x, y: sprite.y, ...extra })
    }
    const p = s.player()
    const w = p.walk
    const t = w ? Math.min(1, w.t / w.dur) : 0
    add(p.sprite, p.elev, { hero: true, bike: p.bike, ...(w ? { x: w.x0 + (w.x1 - w.x0) * t, y: w.y0 + (w.y1 - w.y0) * t, jumping: w.jump } : {}) })
    for (const n of s.npcs()) if (n.o.berryTree === undefined) add(n.sprite, n.z)
    for (const n of s.stills()) add(n.sprite, n.z)
    const pet = s.follower()?.ground()
    if (pet) add(pet.sprite, p.elev, { x: pet.x, y: pet.y })
    for (const g of s.ghosts()?.fxActors() ?? []) {
      add(g.sprite, g.z, { bike: g.bike })
      if (g.pet) add(g.pet.sprite, g.z, { x: g.pet.x, y: g.pet.y })
    }
    return out
  }

  const layer = new StepFxLayer(scene, {
    actors,
    behaviorAt,
    reflectRows: (x, y) => {
      if (!isReflective(behaviorAt(x, y)) || elevationAt(s.map, x, y) === 15) return null
      if (ownsCell(s.map, x, y)) return rowsOf(s.map, x, y)
      const hit = pickNeighbor<NeighborView>(s.map.neighbors ?? [], x, y)
      return hit ? rowsOf(hit.nb, hit.lx, hit.ly) : null
    }
  })

  return {
    sparkle: (x, y) => layer.sparkle(x, y),
    reveal: (id) => conceal.reveal(id),
    concealed: (id) => {
      const h = hidden().find((x) => x.id === id)
      return !!h && !!disguiseOf(h.movement) && conceal.isHidden(h)
    }
  }
}
