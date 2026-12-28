// Arène de Parmanie : un mur invisible heurté s'allume un instant et sonne.
import type Phaser from 'phaser'
import type { JohtoWalls } from '@shared/johtoWalls'
import { audio } from '../audio'
import { romImage } from './johtoDecor'

const TICK = 1000 / 30
const DEPTH = 0.00005 // sur le sol, sous les personnages
const found = new WeakMap<Phaser.Scene, { data: JohtoWalls; tile: number; busy: Set<number> }>()

export function startJohtoWalls(scene: Phaser.Scene, data: JohtoWalls | undefined, tile: number): void {
  if (data) found.set(scene, { data, tile, busy: new Set() })
  else found.delete(scene)
}

/** Le joueur heurte la case (x, y) ; vrai si un mur invisible s'y trouve (son bruit remplace le « toc »). */
export function bumpJohtoWall(scene: Phaser.Scene, x: number, y: number): boolean {
  const here = found.get(scene)
  const i = here?.data.walls.findIndex(([wx, wy]) => wx === x && wy === y) ?? -1
  if (!here || i < 0) return false
  if (here.busy.has(i)) return true
  const { data, tile, busy } = here
  const frames = data.frames[data.walls[i][2]]
  const [dx, dy] = data.offsets[i]
  busy.add(i)
  void audio.playSe(data.sound)
  let image: Phaser.GameObjects.Image | null = null
  let current = 0 // une image chargée trop tard n'est pas posée
  const show = (f: number): void => {
    current = f
    if (!scene.sys.isActive()) return
    if (f >= frames.length) {
      image?.destroy()
      busy.delete(i)
      return
    }
    const p = frames[f]
    romImage(scene, p.pngBase64, (key) => {
      if (current !== f) return
      image?.destroy()
      image = scene.add.image((x + dx + 0.5) * tile - p.ax, (y + dy + 0.5) * tile - p.ay, key).setOrigin(0, 0).setDepth(DEPTH)
    })
    setTimeout(() => show(f + 1), TICK)
  }
  show(0)
  return true
}
