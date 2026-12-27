// Exécution des grandes scènes d'Unys. Tout ce qui ne se voit qu'en 3D (la Ball) rend la main aussitôt à plat ; la
// courbe d'un personnage finit toujours sur sa dernière case, animée ou non.
import { UNYS_COASTER } from './unysFlags'
import type { SinnohOp } from './sinnohRun/types'
import { unysState } from './unysState'

const PLAYER = 255
const TILE = 16
const DIRS = ['down', 'up', 'left', 'right'] as const

const curves = new WeakMap<object, { actor: number; x: number; y: number }>()

export const unysSceneOp: SinnohOp = async (op, a, c) => {
  const { host } = c
  const value = (v: number): number => (v >= 0x4000 ? c.vars[v] ?? 0 : v)
  switch (op) {
    case 'u_curveat': {
      const at = host.playerPos?.()
      if (at) curves.set(unysState(c), { actor: Number(a[0]), x: at.x, y: at.y })
      return true
    }
    case 'u_curve': {
      const base = curves.get(unysState(c))
      if (!base || a.length < 4) return true
      const id = base.actor === 0xff ? PLAYER : base.actor
      const [dx, , dz, dir] = a.slice(-4).map(Number)
      await host.ds?.('curve', id, base.x, base.y, ...a.map(Number))
      host.setObjectPos?.(id, base.x + Math.round(dx / TILE), base.y + Math.round(dz / TILE))
      host.turnObject?.(id, DIRS[dir] ?? 'down')
      return true
    }
    case 'u_lever': { // 4e arène : l'aiguillage qui vient de changer de côté, vu en 3D seulement
      const car = Number(a[0])
      await host.ds?.('mech3d', 'coaster', 'lever', car, c.vars[UNYS_COASTER + car] ?? 0)
      return true
    }
    case 'u_ball': await host.ds?.('mech3d', 'ball', a[0] ? 'appear' : 'jump', ...a.slice(1)); return true
    case 'u_ballwait': await host.ds?.('mech3d', 'ballwait', ...a); return true
    case 'u_cutin':
      await host.ds?.('cutin3d', value(Number(a[0])), Number(a[1]))
      return true
    case 'u_demo': { // cinématique en plein écran, attendue jusqu'au bout
      await host.ds?.('demo3d', value(Number(a[0])), value(Number(a[1] ?? 0)))
      return true
    }
    case 'u_monpic':
      host.monPic?.(Number(a[0]))
      return true
  }
  return null
}
