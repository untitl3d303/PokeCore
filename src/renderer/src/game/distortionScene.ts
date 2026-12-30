// Monde Distorsion à l'écran : murs et plafonds dépliés à côté du sol (images de la ROM) sur le ciel du lieu, héros
// couché ou tête en bas dessus, sauts d'une surface à l'autre, rochers qui tombent, personnages selon l'avancée.
import Phaser from 'phaser'
import { DW_PROGRESS_VAR, dwRideOpen, dwWhere, PANEL_ANGLE, seenDir, type DwArt, type DwCloud, type DwData, type DwDir } from '@shared/distortion'
import { spriteDepth, TOP_LAYER_DEPTH } from '@shared/elevation'
import { panelArt, type Placed } from './distortionArt'
import { lay } from './distortionLay'
import { nudge } from './liftSprite'

const TILE = 16
const RESULT = 0x800d // variable des scripts : quel rocher est tombé
const STEP: Record<DwDir, [number, number]> = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }

export interface DistortionState { vars: Record<number, number>; flags: number[] }

export interface DistortionHooks {
  dw: DwData
  collision: number[]
  width: number
  image: CanvasImageSource
  player: () => Phaser.GameObjects.Sprite
  others: () => Phaser.GameObjects.Sprite[] // compagnon, amis en coop
  tile: () => { x: number; y: number }
  state: () => DistortionState | null
  idle: () => boolean
  surfing: () => boolean
  put: (x: number, y: number) => void // poser le joueur sur une case sans marcher
  leap: (x: number, y: number) => void // saut d'une case, avec ce qui suit un pas
  hold: (on: boolean) => void
  fire: (x: number, y: number) => void // lancer le script posé sur une case
  show: (localId: number, on: boolean) => void
  move: (localId: number, x: number, y: number) => void
  turn: (localId: number, dir: DwDir) => void
  repose: () => void // le joueur change de surface sans changer de direction : son image est à refaire
  npc: (localId: number) => Phaser.GameObjects.Sprite | undefined
}

export class DistortionScene {
  private readonly art: string[] = []
  private shown: { art: DwArt; image: Phaser.GameObjects.Image }[] = []
  private sky: Phaser.GameObjects.Image | null = null
  private clouds: { image: Phaser.GameObjects.Image; c: DwCloud }[] = []
  private time = 0
  private gone = false
  private readonly seen = new Map<number, string>()
  private readonly held = new Set<number>() // pris en main par une scène : les tables n'y touchent plus
  private passing: Phaser.GameObjects.Image | null = null
  private shadowImages: (HTMLImageElement | null)[] = []
  private surface = 0
  private readonly lying = new WeakSet<Phaser.GameObjects.Sprite>()
  private wait = 0

  constructor(private scene: Phaser.Scene, private h: DistortionHooks) {
    void this.dress()
    const onFrame = (_time: number, delta: number): void => this.update(delta)
    scene.events.on('postupdate', onFrame)
    const end = (): void => {
      this.gone = true
      this.shown = []
      this.sky = null
      this.clouds = []
      scene.events.off('postupdate', onFrame)
      for (const key of this.art.splice(0)) if (scene.textures.exists(key)) scene.textures.remove(key)
    }
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, end)
    scene.events.once(Phaser.Scenes.Events.DESTROY, end)
    this.lost()
    this.refresh()
  }

  // Le ciel derrière tout, les images de la ROM sur le décor, puis ce qu'elles laissent nu.
  private async dress(): Promise<void> {
    const load = async (png: string): Promise<HTMLImageElement> => {
      const img = new Image()
      img.src = `data:image/png;base64,${png}`
      await img.decode()
      return img
    }
    const art = this.h.dw.art ?? []
    const shades = this.h.dw.shadows ?? []
    void Promise.all(shades.map((s) => (s.png ? load(s.png) : null))).then((list) => { this.shadowImages = list })
    const [sky, ...images] = await Promise.all([this.h.dw.sky ? load(this.h.dw.sky.png) : null, ...art.map((a) => load(a.png))])
    const puffs = await Promise.all((this.h.dw.sky?.images ?? []).map((png) => (png ? load(png) : null)))
    if (this.gone) return
    const add = (key: string, image: HTMLImageElement, x: number, y: number): Phaser.GameObjects.Image => {
      if (this.scene.textures.exists(key)) this.scene.textures.remove(key)
      this.scene.textures.addImage(key, image)
      this.art.push(key)
      return this.scene.add.image(x, y, key)
    }
    if (sky) this.sky = add('dw-sky', sky, 0, 0).setScrollFactor(0).setDepth(-10)
    for (const [n, c] of (this.h.dw.sky?.clouds ?? []).entries()) {
      const key = `dw-cloud${c.image}`
      const image = this.art.includes(key) ? this.scene.add.image(0, 0, key) : add(key, puffs[c.image]!, 0, 0)
      this.clouds.push({ image: image.setScrollFactor(0).setDepth(-9 + n * 0.01), c })
    }
    const placed: Placed[] = [{ image: this.h.image, x: 0, y: 0 }]
    art.forEach((a, n) => {
      const image = images[n]!
      const depth = a.top ? TOP_LAYER_DEPTH : a.stand !== undefined ? spriteDepth(a.stand, 3) - 0.0001 : 0.005
      this.shown.push({ art: a, image: add(`dw-a${n}`, image, a.x, a.y).setOrigin(0).setDepth(depth) })
      if (!a.top) placed.push({ image, x: a.x, y: a.y }) // une dalle absente pour l'instant ne doit pas être remplacée par la peinte
    })
    for (const { key, x, y } of panelArt(this.scene, this.h.dw, placed, this.h.collision, this.h.width)) {
      this.art.push(key)
      this.scene.add.image(x, y, key).setOrigin(0).setDepth(0.01)
    }
    this.open()
  }

  /** Les dalles qui dépendent d'un drapeau. */
  private open(): void {
    const s = this.h.state()
    for (const { art, image } of this.shown)
      if (art.need) image.setVisible(dwRideOpen({ need: art.need } as Parameters<typeof dwRideOpen>[0], s?.vars[DW_PROGRESS_VAR] ?? 0, (n) => !!s?.flags.includes(n)))
  }

  // Partie enregistrée avant ce découpage : une case qui n'existe plus ramène à un endroit sûr.
  private lost(): void {
    const { x, y } = this.h.tile()
    const cell = x >= 0 && x < this.h.width ? this.h.collision[y * this.h.width + x] : undefined
    if (cell === undefined || cell === 1) this.h.put(this.h.dw.entry.x, this.h.dw.entry.y)
  }

  private panelAt(x: number, y: number): number {
    return this.h.dw.panels.find((p) => x >= p.x && x < p.x + p.w && y >= p.y && y < p.y + p.h)?.kind ?? 0
  }

  /** Direction à dessiner pour qui marche vers `dir` sur la case (x, y) ; la direction logique reste `dir`. */
  drawn(dir: DwDir, x: number, y: number): DwDir {
    return seenDir(dir, this.panelAt(x, y))
  }

  private update(delta: number): void {
    const p = this.h.player()
    if (!p.active) return
    const cam = this.scene.cameras.main
    // le ciel remplit la vue, quel que soit le zoom
    const k = Math.max(cam.width / 256, cam.height / 192) / cam.zoom
    this.sky?.setPosition(cam.width / 2, cam.height / 2).setScale(k)
    this.time += delta / 1000
    for (const { image, c } of this.clouds) {
      const a = c.start + c.speed * this.time
      const rad = (a * Math.PI) / 180
      image.setPosition(cam.width / 2 + (c.x + Math.cos(rad) * c.radius - 128) * k, cam.height / 2 + (c.y + Math.sin(rad) * c.radius - 96) * k).setAngle(a + c.tilt).setScale(k * c.scale)
    }
    const { x, y } = this.h.tile()
    const surface = this.panelAt(x, y)
    lay(p, PANEL_ANGLE[surface], TILE / 2)
    if (surface !== this.surface) {
      this.surface = surface
      this.h.repose()
    }
    // les autres : d'après la case où sont leurs pieds
    for (const o of this.h.others()) {
      const cell = { x: Math.floor(o.x / TILE), y: Math.floor((o.y - 12) / TILE) }
      const angle = PANEL_ANGLE[this.panelAt(cell.x, cell.y)]
      if (!angle && !this.lying.has(o)) continue
      lay(o, angle, o.y - (cell.y * TILE + TILE / 2))
      if (angle) this.lying.add(o)
      else this.lying.delete(o)
    }
    this.wait -= delta
    if (this.wait > 0 || !this.h.idle()) return
    this.wait = 150
    this.refresh()
    this.open()
  }

  private where(localId: number): { x: number; y: number; value: number; dir?: DwDir } | null | undefined {
    const s = this.h.state()
    return dwWhere(this.h.dw, localId, s?.vars[DW_PROGRESS_VAR] ?? 0, (n) => !!s?.flags.includes(n))
  }

  /** Personnages des tables : montrés et placés quand leur fiche change (un script garde la main entre-temps). */
  private refresh(): void {
    for (const id of new Set(this.h.dw.objects.map((o) => o.localId))) {
      if (this.held.has(id)) continue
      const at = this.where(id)
      const now = at ? `${at.x},${at.y}` : ''
      if (this.seen.get(id) === now) continue
      this.seen.set(id, now)
      if (at) this.h.move(id, at.x, at.y)
      if (at && at.dir) this.h.turn(id, at.dir)
      this.h.show(id, !!at)
    }
  }

  hold(localId: number): void {
    this.held.add(localId)
  }

  /** L'ombre traverse le ciel (ou passe sous les plateformes) ; rend la main quand elle est arrivée. */
  shadow(index: number): Promise<void> {
    this.endShadow()
    const s = this.h.dw.shadows?.[index]
    const image = this.shadowImages[index]
    if (!s || !image) return Promise.resolve()
    const key = `dw-shadow${index}`
    if (!this.scene.textures.exists(key)) {
      this.scene.textures.addImage(key, image)
      this.art.push(key)
    }
    const shade = this.scene.add.image(s.x0, s.y0, key).setOrigin(0).setDepth(s.under ? -5 : 1e6)
    this.passing = shade
    return new Promise((done) => {
      this.scene.tweens.add({ targets: shade, x: s.x1, y: s.y1, duration: s.ms, onComplete: () => done() })
      shade.once('destroy', () => done())
    })
  }

  endShadow(): void {
    this.passing?.destroy()
    this.passing = null
  }

  /** Un personnage monte ou descend sans quitter sa case : hauteur en points, de `from` à `to`. */
  lift(localId: number, from: number, to: number, ms: number): Promise<void> {
    const sprite = this.h.npc(localId)
    if (!sprite) return Promise.resolve()
    const rise = (v: number): void => nudge(sprite, 0, -v) // s'ajoute au relief du sol
    rise(from)
    return new Promise((done) => {
      this.scene.tweens.addCounter({ from, to, duration: ms, onUpdate: (t) => rise(t.getValue() ?? to), onComplete: () => (rise(to), done()) })
    })
  }

  /** Le joueur pousse dans `dir` : y a-t-il un saut ? */
  jump(dir: DwDir): boolean {
    const { x, y } = this.h.tile()
    const j = this.h.dw.jumps.find((k) => k.x === x && k.y === y && k.dir === dir)
    if (!j) return false
    if (j.script) {
      if (!this.h.surfing()) return false
      this.h.fire(x, y)
      return true
    }
    const [dx, dy] = STEP[dir]
    const far = Math.abs(j.tx - x) + Math.abs(j.ty - y) > 4
    if (!far) this.h.leap(j.tx, j.ty)
    else
      this.fade(() => {
        this.h.put(j.tx - dx, j.ty - dy)
        this.h.leap(j.tx, j.ty)
      })
    return true
  }

  private fade(then: () => void, done?: () => void): void {
    const cam = this.scene.cameras.main
    this.h.hold(true)
    cam.fadeOut(120)
    cam.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
      this.h.hold(false)
      then()
      cam.fadeIn(160)
      done?.()
    })
  }

  /** Dalle mobile ou ascenseur du même étage : le joueur est emporté jusqu'à la case. */
  ride(x: number, y: number): Promise<void> {
    const t = this.h.tile()
    if (Math.abs(t.x - x) + Math.abs(t.y - y) > 14) return new Promise((done) => this.fade(() => this.h.put(x, y), done))
    const p = this.h.player()
    // la dalle sous ses pieds part avec lui, puis reprend sa place (celle d'arrivée a sa propre image)
    const slab = this.shown.find((s) => s.art.ride === `${t.x},${t.y}` && s.image.visible)
    if (slab) this.scene.tweens.add({ targets: slab.image, x: slab.art.x + (x - t.x) * TILE, y: slab.art.y + (y - t.y) * TILE, duration: 700, ease: 'Sine.inOut' })
    return new Promise((done) => {
      this.scene.tweens.add({
        targets: p, x: x * TILE + TILE / 2, y: y * TILE + TILE, duration: 700, ease: 'Sine.inOut',
        onComplete: () => {
          this.h.put(x, y)
          slab?.image.setPosition(slab.art.x, slab.art.y)
          this.open()
          done()
        }
      })
    })
  }

  isHole(x: number, y: number): boolean {
    return this.h.dw.falls.some((f) => f.x === x && f.y === y)
  }

  /** Un rocher vient d'arriver sur un trou : il disparaît, et la case dit ce qui se passe. */
  fell(localId: number, x: number, y: number): void {
    const at = this.where(localId)
    const s = this.h.state()
    if (!at || !s) return
    s.vars[RESULT] = at.value % 3
    this.h.show(localId, false)
    this.seen.set(localId, '')
    this.h.fire(x, y)
  }
}
