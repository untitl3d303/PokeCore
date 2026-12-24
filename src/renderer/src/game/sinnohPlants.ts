// Plants de baies de Platine sur la carte : terre et plant selon l'état de la partie, 2 poses alternées. Un plant
// à l'écran est signalé (il se met à pousser) ; l'état est redemandé chaque minute et après chaque action.
import { plantPatchOf, type SinnohPlantView } from '@shared/sinnohBerries'
import type Phaser from 'phaser'
import { liftOf, raise } from './liftSprite'
import { decodeCached } from './neighbors'

const W = 16
const H = 34 // la terre fait 18 de haut, le plant 32 : bas communs
const CHECK_MS = 400
const SYNC_MS = 60000

interface Plant {
  patch: number
  sprite: Phaser.GameObjects.Sprite
  seen: boolean
}

export class SinnohPlants {
  private plants: Plant[] = []
  private view: SinnohPlantView | null = null
  private checkAt = 0
  private syncAt = 0
  private asking = false
  private again = false
  private phase = 0
  private stepAt = 0

  constructor(private scene: Phaser.Scene) {}

  clear(): void {
    this.plants = []
    this.checkAt = this.syncAt = 0
  }

  /** Sprite d'un objet de carte ; ignoré si ce n'est pas un plant. */
  add(graphicsId: number, sprite: Phaser.GameObjects.Sprite): void {
    const patch = plantPatchOf(graphicsId)
    if (patch < 0) return
    this.plants.push({ patch, sprite: sprite.setVisible(false), seen: false })
    this.syncAt = 0
  }

  refresh(): void {
    this.syncAt = 0
    this.checkAt = 0
  }

  update(now: number): void {
    if (!this.plants.length) return
    if (now >= this.checkAt) {
      this.checkAt = now + CHECK_MS
      const view = this.scene.cameras.main.worldView
      let fresh = false
      for (const p of this.plants)
        if (!p.seen && view.width > 0 && view.contains(p.sprite.x, p.sprite.y - 8)) p.seen = fresh = true
      if (fresh || now >= this.syncAt) void this.ask(now)
    }
    if (this.view && now >= this.stepAt) {
      this.stepAt = now + this.view.stepMs
      this.phase ^= 1
      for (const p of this.plants) if (p.sprite.active && p.sprite.visible) p.sprite.setFrame(this.phase)
    }
  }

  private async ask(now: number): Promise<void> {
    if (this.asking) return void (this.again = true)
    this.asking = true
    this.syncAt = now + SYNC_MS
    try {
      const view = await window.api.sinnohPlants(this.plants.filter((p) => p.seen).map((p) => p.patch))
      if (!view) return
      await Promise.all(Object.entries(view.art).map(([key, art]) => this.texture(key, art)))
      this.view = view
      this.paint()
    } finally {
      this.asking = false
      if (this.again) {
        this.again = false
        this.refresh()
      }
    }
  }

  private paint(): void {
    for (const p of this.plants) {
      if (!p.sprite.active) continue // scène quittée pendant la demande
      const key = this.view?.patches[p.patch]
      if (key && this.scene.textures.exists(`plant-${key}`)) {
        p.sprite.setTexture(`plant-${key}`, this.phase).setVisible(true)
        raise(p.sprite, liftOf(p.sprite)) // la hauteur du terrain se compte en pixels de la nouvelle image
      }
      else p.sprite.setVisible(false) // terre vide : celle de la carte suffit
    }
  }

  // Planche de 2 poses : la terre, puis le plant par-dessus, centrés et posés sur le même bas.
  private async texture(key: string, art: SinnohPlantView['art'][string]): Promise<void> {
    const name = `plant-${key}`
    if (this.scene.textures.exists(name)) return
    const [soil, plant] = await Promise.all([decodeCached(art.soil), art.plant ? decodeCached(art.plant) : null])
    if (this.scene.textures.exists(name)) return
    const canvas = document.createElement('canvas')
    canvas.width = W * 2
    canvas.height = H
    const g = canvas.getContext('2d')!
    for (const pose of [0, 1]) {
      g.drawImage(soil, pose * W, H - soil.height)
      if (plant) g.drawImage(plant, pose * W, 0, W, plant.height, pose * W, H - plant.height, W, plant.height)
    }
    this.scene.textures.addSpriteSheet(name, canvas as unknown as HTMLImageElement, { frameWidth: W, frameHeight: H })
  }
}
