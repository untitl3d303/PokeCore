import Phaser from 'phaser'
import { BOX_REST, TruckRun, type TruckInfo } from '@shared/truckScene'
import { audio } from '../audio'

const FRAME_MS = 1000 / 60 // une image GBA

export interface TruckHost {
  setMetatile: (x: number, y: number, id: number, impassable: boolean) => void
  boxSprite: (localId: number) => Phaser.GameObjects.Sprite | undefined
  setPan: (x: number, y: number) => void // décalage de la caméra (pixels), comme SetCameraPanning
  lock: (on: boolean) => void
}

// Camion de départ d'Émeraude. Les cartons sont toujours un peu décalés de leur case (comme au retour sur la carte) ;
// à la première arrivée (play) : porte fermée, écran noir, route qui secoue, freinage, porte qui s'ouvre.
export function startTruck(scene: Phaser.Scene, info: TruckInfo, play: boolean, host: TruckHost): void {
  const boxes = info.boxes.map((id) => {
    const s = host.boxSprite(id)
    return s ? { s, x: s.x, y: s.y } : null
  })
  const place = (offs: [number, number][]): void =>
    boxes.forEach((b, i) => {
      if (b && offs[i]) b.s.setPosition(b.x + offs[i][0], b.y + offs[i][1])
    })
  place(BOX_REST)
  if (!play) return

  for (const d of info.door) host.setMetatile(d.x, d.y, d.closed, true)
  host.lock(true)
  const veil = scene.add.rectangle(-4000, -4000, 8000, 8000, 0x000000).setOrigin(0, 0).setScrollFactor(0).setDepth(5000)
  const run = new TruckRun(info.camX)
  let acc = 0
  const tick = (_t: number, delta: number): void => {
    acc += Math.min(delta, 250)
    for (let k = 0; acc >= FRAME_MS && k < 15; k++) {
      acc -= FRAME_MS
      const f = run.next()
      place(f.boxes)
      host.setPan(f.panX, f.panY)
      veil.setAlpha(f.veil)
      if (f.se === 'stop') audio.stopSe() // même lecteur de sons que la route : le freinage la remplace
      if (f.se) void audio.playSe(info.se[f.se])
      if (f.open) for (const d of info.door) host.setMetatile(d.x, d.y, d.open, false)
      if (f.done) {
        stop()
        host.lock(false)
        return
      }
    }
  }
  const stop = (): void => {
    scene.events.off(Phaser.Scenes.Events.UPDATE, tick)
    veil.destroy()
    host.setPan(0, 0)
  }
  scene.events.on(Phaser.Scenes.Events.UPDATE, tick)
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => scene.events.off(Phaser.Scenes.Events.UPDATE, tick))
}
