// Brouillard de Platine à l'écran. Le décor : une image de relief par pièce de carte (comme le décor net), une fois sur
// le sol et une fois sur la couche haute, plus une fois par-dessus le voile de nuit (la couleur du brouillard est fixe
// dans la ROM : la nuit ne l'assombrit pas). Les personnages et leurs effets : voilés d'un bloc, comme leurs panneaux sur DS.
import Phaser from 'phaser'
import { DS_LIFT, spriteFog, type DsFog } from '@shared/dsAmbience'
import { SHARP_PIECE, piecesAround, sharpName, sharpSource, type SharpMap, type SharpOptions } from '@shared/sharpDecor'
import { dayTint } from './dayLightFx'
import { fogPipelines, type FogPiece } from './dsFogPipelines'
import { liftOf } from './liftSprite'
import { getSharpOptions } from './sharpDecorLayer'

const DEPTH_GROUND = 0.0003 // sur le sol, sous les personnages
const DEPTH_TOP = 100.5 // sur la couche haute
const DEPTH_NIGHT = 900.5 // juste sur le voile de nuit (dayLightFx)
const ICONS = 49 // bulles et marques au-dessus des têtes : jamais voilées
const OVER = 101 // personnages sur un pont
const OVER_END = 150
const HALF_TILE = 8
const LIMIT = 2 // demandes à la fois
const KEEP = 2 // pièces gardées hors de la vue
const NEAR = 64 // personnages voilés un peu avant d'entrer dans la vue

interface Piece {
  sig: string // réglage du relief posé ; FLAT : rien encore
  images: Phaser.GameObjects.Image[]
  key?: string
}
type Body = Phaser.GameObjects.Sprite | Phaser.GameObjects.Image

const FLAT = '-'
const ROUGH = 'ébauche' // échelle 1 : dix fois plus vite prête, posée d'abord partout sous le décor net
const CONSOLE = 'console' // sans décor net : l'échelle 1 suffit

let serial = 0

export class DsFogLayer {
  private pieces = new Map<string, Piece>()
  private pending = new Set<string>()
  private veiled = new Set<Body>()
  private gl
  private dead = false

  constructor(private scene: Phaser.Scene, private fog: DsFog, private map: SharpMap | undefined, private hero: () => Phaser.GameObjects.Sprite | undefined) {
    this.gl = fogPipelines(scene.game)
    // une carte retirée n'émet que DESTROY, une scène relancée que SHUTDOWN
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, this.off)
    scene.events.once(Phaser.Scenes.Events.DESTROY, this.off)
  }

  place(on: boolean): void {
    const hero = this.hero()
    if (this.dead || !this.gl || !hero) return
    const { ground, sprite } = this.gl
    ground.fog = this.fog
    ground.hero = { z: hero.y - HALF_TILE, h: liftOf(hero) / DS_LIFT }
    sprite.color = this.fog.color
    const tint = dayTint(this.scene)
    ground.dark = [1 - (tint >> 16) / 255, 1 - ((tint >> 8) & 255) / 255, 1 - (tint & 255) / 255]
    if (on) this.cover()
    for (const p of this.pieces.values()) p.images.forEach((image, i) => image.setVisible(on && (i < 2 || tint !== 0xffffff)))
    this.veil(on)
  }

  private cover(): void {
    const v = this.scene.cameras.main.worldView
    if (!v.width || !this.map) return
    const m = SHARP_PIECE
    const options = getSharpOptions()
    const fine = options ? sharpName(options) : CONSOLE
    const far = KEEP * m
    for (const at of [...this.pieces.keys()]) {
      const [x, y] = at.split(',').map((n) => Number(n) * 16)
      if (x + m <= v.x - far || x >= v.right + far || y + m <= v.y - far || y >= v.bottom + far) this.drop(at)
    }
    const wanted = piecesAround(v.x - m, v.y - m, v.width + 2 * m, v.height + 2 * m, { x: v.centerX, y: v.centerY })
    for (const rough of [true, false])
      for (const { tx, ty } of wanted) {
        const at = `${tx},${ty}`
        const source = sharpSource(this.map, tx, ty)
        if (!source) continue
        if (!this.pieces.has(at)) this.pieces.set(at, { sig: FLAT, images: this.put('__WHITE', tx, ty, true) })
        const { sig } = this.pieces.get(at)!
        if ((rough ? sig !== FLAT : sig === fine) || this.pending.has(at) || this.pending.size >= LIMIT) continue
        this.pending.add(at)
        void this.load(at, rough && options ? ROUGH : fine, tx, ty, source, rough && options ? { scale: 1, aa: true, ground: 0 } : options)
      }
  }

  private put(key: string, tx: number, ty: number, flat: boolean): Phaser.GameObjects.Image[] {
    return [DEPTH_GROUND, DEPTH_TOP, DEPTH_NIGHT].map((depth) => {
      const piece: FogPiece = { y: ty * 16, top: depth === DEPTH_TOP, night: depth === DEPTH_NIGHT, flat }
      const image = this.scene.add.image(tx * 16, ty * 16, key).setOrigin(0, 0).setDisplaySize(SHARP_PIECE, SHARP_PIECE).setDepth(depth)
      if (piece.night) image.setBlendMode(Phaser.BlendModes.ADD)
      return image.setPipeline(this.gl!.ground).setData('weather', true).setData('fogPiece', piece)
    })
  }

  private async load(at: string, sig: string, tx: number, ty: number, from: { group: number; index: number; tx: number; ty: number }, options: SharpOptions | null): Promise<void> {
    let bitmap: ImageBitmap | null = null
    try {
      const png = await window.api.sinnohRelief(from.group, from.index, { tx: from.tx, ty: from.ty }, options)
      // des hauteurs, pas des couleurs : aucune retouche au décodage
      if (png && !this.dead) bitmap = await createImageBitmap(new Blob([png as BlobPart], { type: 'image/png' }), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' })
    } catch (e) {
      console.error('relief', at, e)
    }
    this.pending.delete(at)
    if (this.dead || !this.pieces.has(at)) return bitmap?.close()
    this.drop(at)
    const piece: Piece = { sig, images: [] } // rien à cet endroit : noté, pour ne pas redemander
    if (bitmap) {
      piece.key = `relief-${++serial}`
      this.scene.textures.addImage(piece.key, bitmap as unknown as HTMLImageElement)?.setFilter(Phaser.Textures.FilterMode.NEAREST)
      piece.images = this.put(piece.key, tx, ty, false)
    }
    this.pieces.set(at, piece)
  }

  private drop(at: string): void {
    const p = this.pieces.get(at)
    if (!p) return
    for (const i of p.images) i.destroy()
    if (p.key) {
      const source = this.scene.textures.get(p.key).source[0].source as unknown as ImageBitmap
      this.scene.textures.remove(p.key)
      source.close()
    }
    this.pieces.delete(at)
  }

  private veil(on: boolean): void {
    const hero = this.hero()!
    const { sprite } = this.gl!
    const v = this.scene.cameras.main.worldView
    for (const o of [...this.veiled]) if (!o.scene) this.veiled.delete(o)
    for (const o of this.scene.children.list) {
      if (!(o instanceof Phaser.GameObjects.Sprite || o instanceof Phaser.GameObjects.Image) || o.getData('weather')) continue
      const body = (o.depth > DEPTH_GROUND && o.depth < ICONS) || (o.depth > OVER && o.depth < OVER_END)
      const seen = o.x > v.x - NEAR && o.x < v.right + NEAR && o.y > v.y - NEAR && o.y < v.bottom + 2 * NEAR
      // les effets sous les pieds n'ont pas de hauteur à eux : celle du joueur
      const lift = o.getData('lift') === undefined ? liftOf(hero) : liftOf(o)
      const z = o.y + (1 - o.originY) * o.displayHeight + lift - HALF_TILE
      const amount = on && body && seen ? spriteFog(this.fog, hero.y - HALF_TILE - z, (lift - liftOf(hero)) / DS_LIFT) : 0
      if (amount > 0) {
        sprite.amounts.set(o, amount)
        if (this.veiled.has(o)) continue
        o.setPipeline(sprite)
        this.veiled.add(o)
      } else if (this.veiled.delete(o)) o.resetPipeline()
    }
  }

  private off = (): void => this.destroy()

  destroy(): void {
    if (this.dead) return
    this.dead = true
    this.scene.events.off(Phaser.Scenes.Events.SHUTDOWN, this.off)
    this.scene.events.off(Phaser.Scenes.Events.DESTROY, this.off)
    for (const at of [...this.pieces.keys()]) this.drop(at)
    for (const o of this.veiled) if (o.scene) o.resetPipeline()
    this.veiled.clear()
  }
}
