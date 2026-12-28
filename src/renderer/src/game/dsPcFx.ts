// PC de Sinnoh et de Johto : la carte est une image, l'écran de la ROM est posé par-dessus. Il joue son allumage et
// reste sur sa dernière image ; à la fermeture du menu il joue son extinction puis disparaît.
import { DS_TICK_MS, type DsHealSheet, type DsPcArt } from '@shared/dsHeal'
import { dsSheetTexture } from './dsHealFx'
import type MapScene from './MapScene'

const arts = new WeakMap<MapScene, DsPcArt[]>()

export function setDsPc(scene: MapScene, pcs: DsPcArt[] | undefined): void {
  arts.set(scene, pcs ?? [])
}

export interface DsPcHandle {
  close: () => void
}

/** Ordinateur dont la case (x, y) fait partie : le meuble en occupe parfois deux, l'une au-dessus de l'autre. */
export const dsPcAt = (pcs: DsPcArt[], x: number, y: number): DsPcArt | undefined => pcs.find((p) => p.tx === x && p.ty === y) ?? pcs.find((p) => p.tx === x && Math.abs(p.ty - y) === 1)

/** `done` : fin de l'allumage (tout de suite si cet ordinateur n'a pas d'images). */
export function playDsPc(scene: MapScene, x: number, y: number, done: () => void): DsPcHandle {
  const pc = dsPcAt(arts.get(scene) ?? [], x, y)
  let image: Phaser.GameObjects.Image | null = null
  let timers: Phaser.Time.TimerEvent[] = []
  let closed = false
  const play = async (name: string, sheet: DsHealSheet, end: () => void): Promise<void> => {
    const key = `ds-pc-${name}`
    // image illisible : le PC s'ouvre quand même
    if (!pc || !(await dsSheetTexture(scene, key, sheet).catch(() => false))) return end()
    if (closed !== (name === 'off')) return end() // fermé pendant le chargement : l'extinction a pris la suite
    timers.forEach((t) => t.remove())
    timers = []
    let at = 0
    sheet.steps.forEach(([view, ticks]) => {
      const show = (): void => {
        image ??= scene.add.image(pc.x, pc.y, key, view).setOrigin(0, 0).setDepth(101)
        image.setTexture(key, view)
      }
      if (at === 0) show()
      else timers.push(scene.time.delayedCall(at, show))
      at += ticks * DS_TICK_MS
    })
    timers.push(scene.time.delayedCall(at, end))
  }
  void (pc ? play('on', pc.on, done) : Promise.resolve().then(done))
  return {
    close: () => {
      closed = true
      if (!pc) return
      void play('off', pc.off, () => image?.destroy())
    }
  }
}
