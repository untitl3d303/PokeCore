// Extras de HeartGold, côté fenêtre : les machines de la salle des générateurs. Aucun effet ne bloque un script.
import type Phaser from 'phaser'
import type { JohtoGenerator, JohtoProps } from '@shared/johtoProps'
import { flyAway } from '../dsFlightScreen'
import { romImage, type DecorState } from '../johtoDecor'
import type { HostPart } from './types'

const TICK = 1000 / 30
const FLOOR = 0.00004 // sur la carte, sous les personnages

const rooms = new WeakMap<Phaser.Scene, () => void>() // relit les drapeaux

/** Pose les machines selon leurs drapeaux, au chargement de la carte puis à la demande du script. */
export function startJohtoGenerators(scene: Phaser.Scene, props: JohtoProps | undefined, state: () => DecorState | null | undefined): void {
  rooms.delete(scene)
  const list = props?.generators
  if (!list?.length) return
  const images: (Phaser.GameObjects.Image | undefined)[] = []
  const keys = new Map<string, string>() // PNG -> texture chargée
  let off: boolean[] = []
  const read = (): void => {
    off = list.map((g) => !!state()?.flags.includes(g.flag))
  }
  const frame = (g: JohtoGenerator, i: number): string | null =>
    off[i] ? g.off : g.on[Math.floor(scene.time.now / (g.every * TICK)) % g.on.length] ?? null
  const tick = (): void => {
    list.forEach((g, i) => {
      const png = frame(g, i)
      const key = png ? keys.get(png) : undefined
      if (!key) return void images[i]?.setVisible(false)
      const image = (images[i] ??= scene.add.image(g.x, g.y, key).setOrigin(0, 0).setDepth(FLOOR))
      if (image.texture.key !== key) image.setTexture(key)
      image.setVisible(true)
    })
  }
  for (const g of list) for (const png of [...g.on, ...(g.off ? [g.off] : [])]) romImage(scene, png, (key) => keys.set(png, key))
  read()
  rooms.set(scene, read)
  scene.events.on('update', tick)
  scene.events.once('shutdown', () => scene.events.off('update', tick))
}

export const johtoKeepsHost: HostPart = (op, args, d) => {
  if (op !== 'jkGen' && op !== 'jkFly') return null
  const scene = d.silent ? null : d.scene()
  if (op === 'jkFly') return scene?.isReady() ? flyAway(scene, args as number[]).then(() => 0, (e) => (console.error('[vol]', e), 0)) : 0
  if (scene) rooms.get(scene)?.()
  return 0
}
