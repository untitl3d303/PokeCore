// Un personnage suit une courbe de la ROM : sa case de base, puis [dx, dy, dz, sens] par image (30 par seconde).
// La hauteur relève le dessin, à plat comme en 3D. Rend toujours la main, même si la carte change en route.
import { spriteDepth } from '@shared/elevation'
import { raise } from './liftSprite'
import type MapScene from './MapScene'

const TILE = 16
const DIRS = ['down', 'up', 'left', 'right'] as const
const FRAME_MS = 1000 / 30

export function unysCurve(scene: MapScene, [id, bx, by, ...frames]: number[]): number | Promise<number> {
  const sprite = scene.spriteOf(id)
  if (!sprite || frames.length < 4) return 0
  return new Promise((done) => {
    let at = 0
    const step = (): void => {
      if (!sprite.active || at + 3 >= frames.length) return done(0)
      const [dx, dy, dz, dir] = frames.slice(at, at + 4)
      scene.turnObject(id, DIRS[dir] ?? 'down')
      sprite.setPosition(bx * TILE + TILE / 2 + dx, by * TILE + TILE + dz)
      sprite.setDepth(spriteDepth(sprite.y, 3))
      raise(sprite, dy)
      at += 4
      setTimeout(step, FRAME_MS)
    }
    step()
  })
}
