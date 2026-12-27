// Animation DS -> effets sur l'image d'un monstre dans la scène 240x112 (logique pure) : décalage en pixels de la
// scène, taille (perspective comprise), rotation, transparence. Même projection que le décor 3D (shared/dsStage).
// Caméra mobile : le monstre est une image face à la caméra posée sur le terrain ; place et taille viennent de la
// caméra du moment, comparées à la caméra au repos (celle où l'écran de combat pose les monstres).
import type { MoveAnimData } from '../moveAnimTypes'
import { dsCamFrame, dsScreen, dsSceneYScale, dsShapeCam, dsViewPoint, type DsCamFrame } from '../dsStage'
import type { DsMonState } from './vmMons'
import { defaultPos, type DsStyle } from './vmPlace'

type V3 = [number, number, number]

export interface DsMonFx {
  x: number
  y: number
  scale: [number, number]
  rot: number // degrés, sens des aiguilles d'une montre (CSS)
  alpha: number // 0-1
  hidden: boolean
}

/** Caméra de la machine d'effets (œil et cible en virgule fixe) -> repère de projection. */
export function vmCamFrame(v: { eye: V3; target: V3 }): DsCamFrame {
  const f = (p: V3): V3 => [p[0] / 4096, p[1] / 4096, p[2] / 4096]
  return dsCamFrame(f(v.eye), f(v.target))
}

/** Point du terrain (virgule fixe) -> pixel de la scène 240x112 et profondeur (caméra au repos ou `cam`). */
export function scenePoint(p: V3, cam?: DsCamFrame): { x: number; y: number; depth: number } {
  const w: V3 = [p[0] / 4096, p[1] / 4096, p[2] / 4096]
  const v = dsViewPoint(w, cam)
  const s = dsScreen(v)
  return { x: (s.x * 240) / 256, y: s.y * dsSceneYScale(w[2]), depth: v[2] }
}

export function dsMonFx(m: DsMonState, pos: number, cam?: DsCamFrame, style: DsStyle = 0): DsMonFx {
  const rest = style > 1 ? dsShapeCam(style === 2 ? 'triple' : 'rotation') : undefined
  const base = scenePoint(defaultPos(pos, style), rest)
  const now = scenePoint([m.pos[0] + m.offset[0], m.pos[1] + m.offset[1], m.pos[2] + m.offset[2]], cam)
  const persp = now.depth > 0.01 ? base.depth / now.depth : 1
  const k = (i: 0 | 1): number => (m.scaleOff[i] / 4096) * (m.scale[i] / 4096) * persp
  const turn = ((m.rot >> 12) & 0xffff) / 0x10000
  return {
    x: now.x - base.x,
    y: now.y - base.y,
    scale: [k(0), k(1)],
    rot: turn > 0.5 ? (1 - turn) * 360 : -turn * 360,
    alpha: Math.max(0, Math.min(31, m.alpha)) / 31,
    hidden: m.hidden || m.removed || now.depth <= 0.01 // derrière la caméra : rien à montrer
  }
}

// Commandes de son des scripts GBA (playse et variantes) : numéro sur 2 octets.
const SOUND_OPS = new Set([0x09, 0x19, 0x1b, 0x1c, 0x1d, 0x26, 0x27])

/** Sons de l'animation GBA d'une attaque, dans l'ordre du script (sauts et appels suivis une fois). */
export function gbaMoveSounds(data: MoveAnimData, move: number): number[] {
  const out: number[] = []
  const seen = new Set<string>()
  const walk = (key: string | undefined): void => {
    if (!key || seen.has(key) || seen.size > 64) return
    seen.add(key)
    for (const c of data.scripts[key] ?? []) {
      if (SOUND_OPS.has(c[0] as number)) out.push((((c[1] as number) | ((c[2] as number) << 8)) & 0xffff) >>> 0)
      for (const a of c.slice(1)) if (typeof a === 'string' && data.scripts[a]) walk(a)
    }
  }
  walk(data.moves[move])
  return out
}
