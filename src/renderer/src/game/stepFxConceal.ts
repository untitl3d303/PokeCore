// Personnages déguisés (arbre, rocher, sable) ou enterrés : cachés jusqu'à ce qu'ils voient le joueur (ou qu'on leur
// parle), puis découverts comme sur console. Le personnage est rendu transparent : la scène garde la main sur sa
// visibilité.
import Phaser from 'phaser'
import { animLength, disguiseOf, FXO, GRASS_DISGUISE, type Disguise } from '@shared/stepFxRules'
import { addFxTextures, loadStepFx, type StepFxAssets } from './stepFxAssets'
import { FxSprite } from './stepFxSprites'
import { liftOf } from './liftSprite'

export interface Hidden {
  id: number
  movement: number
  sprite: Phaser.GameObjects.Sprite
}

const DISGUISE = { tree: FXO.treeDisguise, rock: FXO.rockDisguise, sand: FXO.sandDisguise, grass: GRASS_DISGUISE }

export class StepFxConceal {
  private assets: StepFxAssets | null = null
  private covers = new Map<number, FxSprite>()
  private revealed = new Set<number>()
  private running: { fx: FxSprite; end: number; x: number; y: number; depth: number; done: () => void }[] = []

  constructor(private scene: Phaser.Scene, private list: () => Hidden[]) {
    const onUpdate = (_t: number, delta: number): void => this.update(Math.min(delta, 100))
    scene.events.on('postupdate', onUpdate)
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      scene.events.off('postupdate', onUpdate)
      this.covers.clear()
      for (const r of this.running) r.done()
      this.running = []
    })
    void loadStepFx().then((a) => {
      if (!a || !scene.sys?.isActive()) return
      addFxTextures(scene, a)
      this.assets = a
    })
  }

  // Vrai tant que ce personnage n'est pas découvert (sans les images, il reste visible).
  isHidden(h: Hidden): boolean {
    return !!this.assets && !!disguiseOf(h.movement) && !this.revealed.has(h.id)
  }

  reveal(id: number): Promise<void> {
    const h = this.list().find((x) => x.id === id)
    if (!h || !this.isHidden(h)) return Promise.resolve()
    const kind = disguiseOf(h.movement) as Disguise
    const buried = kind === 'buried'
    const fx = buried ? FxSprite.make(this.scene, this.assets!, FXO.ashPuff) : this.covers.get(id)
    this.covers.delete(id)
    this.revealed.add(id)
    h.sprite.setAlpha(1) // sous le déguisement qui s'ouvre (ou la cendre qui jaillit)
    if (!fx) return Promise.resolve()
    if (!buried) fx.restart(1)
    const sheet = this.assets!.meta.sheets[buried ? FXO.ashPuff : DISGUISE[kind as keyof typeof DISGUISE]]
    const end = animLength(sheet.anims[buried ? 0 : 1] ?? sheet.anims[0])
    return new Promise((resolve) => {
      this.running.push({ fx, end, x: h.sprite.x, y: h.sprite.y - (buried ? 8 : h.sprite.frame.realHeight / 2), depth: h.sprite.depth + 0.0001, done: resolve })
    })
  }

  private update(delta: number): void {
    if (!this.assets) return
    for (const h of this.list()) {
      if (!this.isHidden(h)) continue // découvert (ou en train : le déguisement qui s'ouvre le couvre)
      h.sprite.setAlpha(0)
      const kind = disguiseOf(h.movement)
      if (kind === 'buried' || !kind) continue
      let fx = this.covers.get(h.id)
      if (!fx) {
        const made = FxSprite.make(this.scene, this.assets, DISGUISE[kind])
        if (!made) continue
        this.covers.set(h.id, (fx = made))
      }
      fx.img.setVisible(h.sprite.visible)
      fx.place(h.sprite.x, h.sprite.y - fx.img.height / 2, h.sprite.depth + 0.00001, liftOf(h.sprite))
    }
    for (const r of [...this.running]) {
      r.fx.tick(delta)
      r.fx.place(r.x, r.y, r.depth)
      if (r.fx.t < r.end) continue
      r.fx.destroy()
      this.running.splice(this.running.indexOf(r), 1)
      r.done()
    }
  }
}

