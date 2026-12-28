// Arène d'Unionpolis : le noir posé sur la salle et les faisceaux des lampes (joueur, amis, dresseurs). Sous un
// faisceau le décor retrouve ses couleurs, teinté par la lampe ; le joueur n'est jamais assombri.
import { drawLamp, FOG_COLOR, LAMP_DIRS, lampPose, lampSize, type GymLamp } from '@shared/gymLamp'
import { liftOf } from './liftSprite'

type Sprite = import('phaser').GameObjects.Sprite
type Img = import('phaser').GameObjects.Image
type Scene = import('phaser').Scene

export const LAMP_VEIL = 101 // au-dessus du décor qui passe devant les personnages (100)
const FPS = 30
const TILE = 16
const EDGE = 16 // le noir dépasse la vue : la caméra bouge après lui

/** Quelqu'un qui porte une lampe. */
export interface LampHolder {
  id: string
  sprite: Sprite
  dir: string
  x: number // case
  y: number
  reach: number
  lit: boolean // jamais assombri (joueurs)
}

export interface LampWorld {
  holders(): LampHolder[]
  /** Ce qui arrête la lumière sur cette case : rien, un mur (null) ou un personnage. */
  stop(x: number, y: number): undefined | null | { x: number; y: number }
  dark: number // 0 à 1
}

interface Beam { size: number; color: ImageData; mask: ImageData; colorTex: import('phaser').Textures.CanvasTexture; maskTex: import('phaser').Textures.CanvasTexture; light: Img; hole: Img; key: string; seen: boolean }

let seq = 0

export class GymLamps {
  private veil: import('phaser').GameObjects.RenderTexture | null = null
  private beams = new Map<string, Beam>()
  private tex: Uint8Array
  private t = 0
  private id = seq++

  constructor(private scene: Scene, private lamp: GymLamp, private world: LampWorld) {
    this.tex = Uint8Array.from(atob(lamp.tex.rgba), (c) => c.charCodeAt(0))
    scene.events.once('shutdown', () => {
      for (const id of [...this.beams.keys()]) this.drop(id)
      this.veil = null // détruit avec la scène
    })
  }

  private drop(id: string): void {
    const b = this.beams.get(id)
    if (!b) return
    b.light.destroy()
    b.hole.destroy()
    this.scene.textures.remove(b.colorTex)
    this.scene.textures.remove(b.maskTex)
    this.beams.delete(id)
  }

  private beam(h: LampHolder): Beam | null {
    const size = lampSize(this.lamp, h.reach)
    const old = this.beams.get(h.id)
    if (old?.size === size) return old
    this.drop(h.id)
    const name = `lampe${this.id}-${h.id}`
    const colorTex = this.scene.textures.createCanvas(name, size, size)
    const maskTex = this.scene.textures.createCanvas(`${name}-trou`, size, size)
    if (!colorTex || !maskTex) return null
    const image = (key: string): Img => this.scene.make.image({ key, add: false }).setOrigin(0.5, 0.5)
    const b: Beam = { size, color: new ImageData(size, size), mask: new ImageData(size, size), colorTex, maskTex, light: image(name), hole: image(`${name}-trou`), key: '', seen: true }
    this.beams.set(h.id, b)
    return b
  }

  // forme du faisceau de ce personnage, redessinée seulement quand elle change
  private aim(h: LampHolder): Beam | null {
    const b = this.beam(h)
    if (!b) return null
    const dir = Math.max(0, LAMP_DIRS.indexOf(h.dir as (typeof LAMP_DIRS)[number]))
    const [dx, dy] = [[0, -1], [0, 1], [-1, 0], [1, 0]][dir]
    const cx = h.sprite.x
    const cy = h.sprite.y - TILE / 2
    let free = 0
    let gap = 0
    for (; free < h.reach; free++) {
      const at = [h.x + dx * (free + 1), h.y + dy * (free + 1)]
      const stop = this.world.stop(at[0], at[1])
      if (stop === undefined) continue
      const [sx, sy] = stop ? [stop.x, stop.y] : [at[0] * TILE + 8, at[1] * TILE + 8]
      gap = (sx - cx) * dx + (sy - cy) * dy
      break
    }
    const pose = lampPose(this.lamp, dir, free, h.reach, gap)
    const frame = Math.floor(this.t) % this.lamp.shift.length
    const key = `${dir},${pose.scale},${pose.offset},${frame}`
    if (key !== b.key) {
      b.key = key
      drawLamp(this.lamp, this.tex, pose, frame, b.size, b.color.data, b.mask.data)
      for (const [tex, data] of [[b.colorTex, b.color], [b.maskTex, b.mask]] as const) {
        tex.context.putImageData(data, 0, 0)
        tex.refresh()
      }
    }
    const y = cy - liftOf(h.sprite)
    b.light.setPosition(cx, y)
    b.hole.setPosition(cx, y)
    b.seen = true
    return b
  }

  update(delta: number): void {
    this.t += (Math.min(delta, 100) * FPS) / 1000
    const cam = this.scene.cameras.main
    const k = cam.zoom || 1
    const w = Math.ceil(cam.width + 2 * EDGE * k)
    const h = Math.ceil(cam.height + 2 * EDGE * k)
    if (!this.veil || this.veil.width !== w || this.veil.height !== h) {
      this.veil?.destroy()
      this.veil = this.scene.add.renderTexture(0, 0, w, h).setOrigin(0, 0).setDepth(LAMP_VEIL)
    }
    const veil = this.veil
    // calé sur les points de l'écran : le bord du noir suit exactement les personnages
    const x0 = Math.round((cam.midPoint.x - cam.width / k / 2 - EDGE) * k) / k
    const y0 = Math.round((cam.midPoint.y - cam.height / k / 2 - EDGE) * k) / k
    veil.setPosition(x0, y0).setScale(1 / k)
    veil.camera.setOrigin(0, 0).setZoom(k).setScroll(x0, y0)
    for (const b of this.beams.values()) b.seen = false
    const aimed = this.world.holders().filter((p) => p.sprite.active).flatMap((holder) => {
      const beam = holder.sprite.visible ? this.aim(holder) : null
      return beam ? [{ holder, beam }] : []
    })
    for (const [id, b] of this.beams) if (!b.seen) this.drop(id)
    veil.clear()
    veil.fill(FOG_COLOR, this.world.dark)
    // vers le haut, le faisceau part derrière le personnage ; ailleurs il passe devant
    const back = aimed.filter((a) => a.holder.dir === 'up')
    const front = aimed.filter((a) => a.holder.dir !== 'up')
    for (const a of back) this.shine(a.beam)
    for (const { holder } of back) if (!holder.lit) this.shade(holder.sprite)
    for (const { holder } of aimed) if (holder.lit) veil.erase(holder.sprite)
    for (const a of front) this.shine(a.beam)
  }

  private shine(b: Beam): void {
    this.veil?.erase(b.hole)
    this.veil?.draw(b.light)
  }

  // silhouette remise dans le noir devant son propre faisceau
  private shade(s: Sprite): void {
    const alpha = s.alpha
    this.veil?.erase(s)
    s.setTintFill(FOG_COLOR).setAlpha(alpha * this.world.dark)
    this.veil?.draw(s)
    s.clearTint().setAlpha(alpha)
  }
}
