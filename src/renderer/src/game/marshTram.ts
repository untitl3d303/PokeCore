// Le wagon du Grand Marais : posé à son arrêt, il vient quand on l'appelle et emporte le joueur.
import { callPlan, ridePlan, tramSlowRow, TRAM_ROWS, TRAM_X, type DsTram } from '@shared/sinnohMarsh'
import { spriteDepth } from '@shared/elevation'
import { audio } from '../audio'
import { decodeCached } from './neighbors'

const TILE = 16
const TICK_MS = 1000 / 30 // cadence de la console

/** Ce que la scène prête au trajet. */
export interface TramRider {
  player: () => import('phaser').GameObjects.Sprite
  tile: () => { x: number; y: number }
  put: (x: number, y: number) => void
}

export class MarshTram {
  private image: import('phaser').GameObjects.Image | null = null
  private z: number

  constructor(private scene: import('phaser').Scene, private data: DsTram, stop: number) {
    this.z = TRAM_ROWS[stop] * TILE
    const key = 'marsh-tram'
    void decodeCached(data.piece.png).then((img) => {
      if (!scene.sys.isActive()) return
      if (!scene.textures.exists(key)) scene.textures.addImage(key, img)
      this.image = scene.add.image(0, 0, key).setOrigin(data.piece.ax / data.piece.w, data.piece.ay / data.piece.h)
      this.set(this.z)
    })
  }

  private set(z: number): void {
    this.z = z
    const { originX, originZ, piece } = this.data
    const y = z - originZ * TILE
    this.image?.setPosition(TRAM_X - originX * TILE, y).setDepth(spriteDepth(y + piece.h - piece.ay, 3))
  }

  private run(ms: number, step: (t: number) => void): Promise<void> {
    return new Promise((done) => {
      this.scene.tweens.addCounter({ from: 0, to: 1, duration: ms, onUpdate: (t) => step(t.getValue() ?? 0), onComplete: () => { step(1); done() } })
    })
  }

  private se(id: number): Promise<number> {
    return id ? audio.playSe(id) : Promise.resolve(0)
  }

  async call(from: number, to: number): Promise<void> {
    const { path, brakeAt } = callPlan(TRAM_ROWS[from] * TILE, TRAM_ROWS[to] * TILE, tramSlowRow(from, to), this.data.speeds, this.data.frames)
    let at = -1
    await this.run(path.length * TICK_MS, (t) => {
      const i = Math.min(path.length - 1, Math.floor(t * path.length))
      if (at < brakeAt && i >= brakeAt) void this.se(this.data.se.brake)
      at = i
      this.set(path[i])
    })
  }

  async ride(from: number, to: number, rider: TramRider): Promise<void> {
    const { originZ, se } = this.data
    const seconds = await this.se(se.start)
    await new Promise((done) => setTimeout(done, seconds * 1000))
    const x = rider.tile().x
    let row = rider.tile().y + originZ
    const dest = TRAM_ROWS[to] - 1 // le joueur finit une case avant le centre du wagon
    const dir = dest > row ? 1 : -1
    for (const step of ridePlan(row, dest, tramSlowRow(from, to))) {
      if (!this.scene.sys.isActive()) return
      if (step.sound) void this.se(step.sound === 'go' ? se.go : se.brake)
      const start = (row - originZ + 1) * TILE
      await this.run(step.frames * TICK_MS, (t) => {
        const feet = start + dir * t * TILE
        rider.player().setPosition(rider.player().x, Math.round(feet)).setDepth(spriteDepth(feet, 3))
        this.set(originZ * TILE + feet) // centre du joueur + une demi-case = ses pieds
      })
      row += dir
      rider.put(x, row - originZ)
    }
  }
}
