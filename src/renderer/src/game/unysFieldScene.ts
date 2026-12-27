// Unys en 3D pendant le jeu : le décor est dessiné dans un canvas placé DERRIÈRE celui de Phaser, transparent. Phaser garde
// la partie (cases, scripts, réseau) et ce qui est collé à l'écran (fondus, météo, noir des grottes) ; ses personnages sont
// recopiés en panneaux (unysFieldPanels). Sans réglage, sans WebGL2 ou à la moindre panne : l'image à plat, sans rien dire.
import type Phaser from 'phaser'
import type { FieldDoor } from '@shared/ds3d/fieldAnim'
import type { FieldReply, FieldZone } from '@shared/ds3d/fieldPack'
import { projectField } from '@shared/ds3d/fieldView'
import { heightOfLift } from '@shared/ds3d/fieldGround'
import { liftAtFeet, type LiftMap } from '@shared/lift'
import { liftOf } from './liftSprite'
import { RailKeys, type RailGround } from './unysFieldKeys'
import type { RailProbe } from '@shared/ds3d/fieldRail'
import type { Direction } from '@shared/maps'
import { setMapBackdrop } from './transitionDraw'
import { UnysField } from './unysField'
import { RAFT_STAMP } from './unysFieldMech'
import { UnysFieldOrders } from './unysFieldOrders'
import { UnysFieldPanels, type FieldFocus } from './unysFieldPanels'
import { renderScale, unys3dWanted } from './unysFieldSetting'

const TILE = 16
// mécanismes posés dès l'arrivée : ascenseurs de l'arène et de son entrée, montagnes russes
const REST_MECH: Record<number, string> = { 29: 'web', 108: 'wind', 97: 'lift', 98: 'lift', 585: 'coaster', 241: 'water', 242: 'water', 243: 'water', 244: 'water', 245: 'water', 246: 'water', 247: 'water', 248: 'water' } // 241 à 248 : sous l'eau
const WAIT_MS = 3000 // au plus, avant de montrer une carte pas encore prête
const ASK_EVERY = 6 // images entre deux regards aux blocs manquants
const ASK_MAX = 6
const FIRST_MAX = 64 // autant que le côté principal en accepte
const SWEEP_EVERY = 600

/** Ce que la scène suit ; rempli par MapScene à chaque image, jamais recréé. */
export interface SceneFocus extends FieldFocus {
  hero: { x: number; y: number }
  light: Phaser.GameObjects.Graphics | null
  doors?: readonly FieldDoor[] // portes commandées par le jeu, cases de la carte (doorFx)
}
interface Next {
  group: number
  index: number
  zone: FieldZone | null
  reply: FieldReply | null
}
export { unys3dWanted }
let view: UnysFieldView | null = null
let broken = false

/** Avant l'échange des scènes : charge la zone et les blocs autour de l'arrivée. Sans effet si la 3D est éteinte. */
export async function prepareUnysField(game: Phaser.Game, group: number, index: number, map: LiftMap, spawn?: { x: number; y: number } | null): Promise<void> {
  if (broken || !game.config.transparent || !unys3dWanted()) return
  try {
    view ??= new UnysFieldView(game)
  } catch {
    broken = true // pas de WebGL2 ici : image à plat
    return
  }
  const px = (spawn?.x ?? map.width / 2) * TILE + TILE / 2
  const py = (spawn?.y ?? map.height / 2) * TILE + TILE
  const ready = Promise.race([view.prepare(group, index, px, py, heightOfLift(liftAtFeet(map, [], px, py, 3))), new Promise<void>((r) => setTimeout(r, WAIT_MS))])
  await ready.catch((e) => console.warn('Unys en 3D, carte à plat :', e)) // la zone reste vide : attach garde l'image à plat
}

export const unysScriptCam = (a: number[]): number | Promise<number> => view?.orders.camera(a) ?? 0
export const unysScriptStadium = (cmd: number, a: number, b: number, cls: number, name: string): number | Promise<number> => view?.orders.stadium(cmd, a, b, cls, name) ?? 0
export const unysScriptShake = (a: number[]): void => view?.orders.shake(a)
export const unysScriptMech = (a: (string | number)[]): number | Promise<number> => view?.orders.mech(a.map(String)) ?? 0
/** Fin de create() : la scène passe en 3D si sa zone est prête, sinon elle reste à plat. */
export function attachUnysField(scene: Phaser.Scene, focus: (f: SceneFocus) => void, border: () => boolean, liftAt: FieldFocus['liftAt']): void {
  view?.attach(scene, focus, border, liftAt)
}

/** Lieux à rails vus en 3D : la flèche tenue devient le sens de la carte qui va de ce côté-là. Ailleurs : inchangée. */
export function unysRailKey(scene: Phaser.Scene, held: Direction | null, tx: number, ty: number, probe: RailProbe): Direction | null {
  return view ? view.railKey(scene, held, tx, ty, probe) : held
}

class UnysFieldView {
  private keys = new RailKeys()
  private railGround: RailGround = { lines: [], origin: [0, 0], look: new Float64Array(3), height: (x, z, up) => this.field.ground(x, z, heightOfLift(up)) }
  private canvas = document.createElement('canvas')
  private field: UnysField
  private panels: UnysFieldPanels
  private next: Next | null = null
  private turn = 0 // numéro de la dernière préparation : les réponses plus anciennes sont jetées
  private scene: Phaser.Scene | null = null
  private read: ((f: SceneFocus) => void) | null = null
  private focus: SceneFocus = { sprite: { x: 0, y: 0 }, hop: 0, pan: { x: 0, y: 0 }, liftAt: () => 0, hero: { x: 0, y: 0 }, light: null }
  private here = { group: 0, index: 0 }
  private asking = false
  private count = 0
  private spot = new Float64Array(3)

  constructor(private game: Phaser.Game) {
    this.field = new UnysField(this.canvas)
    this.panels = new UnysFieldPanels(this.field)
    const c = this.canvas
    c.style.cssText = 'position:absolute;visibility:hidden;pointer-events:none'
    c.addEventListener('webglcontextlost', this.fail)
    game.canvas.style.position = 'relative'
    game.canvas.parentElement!.insertBefore(c, game.canvas)
    this.place()
    game.scale.on('resize', this.place)
    game.events.on('prerender', this.frame)
    game.events.once('destroy', this.dispose)
    if (import.meta.env.DEV) (window as unknown as { __ds3d: unknown }).__ds3d = this.field.world.stats
  }

  private place = (): void => {
    const g = this.game.canvas
    const k = renderScale()
    this.canvas.width = Math.max(1, Math.round(g.width * k))
    this.canvas.height = Math.max(1, Math.round(g.height * k))
    const s = this.canvas.style
    s.left = `${g.offsetLeft}px`
    s.top = `${g.offsetTop}px`
    s.width = `${g.offsetWidth}px`
    s.height = `${g.offsetHeight}px`
  }

  private show(on: boolean): void {
    const v = on ? 'visible' : 'hidden'
    if (this.canvas.style.visibility === v) return
    this.canvas.style.visibility = v
    setMapBackdrop(on ? this.canvas : null)
  }

  async prepare(group: number, index: number, px: number, py: number, height: number): Promise<void> {
    const turn = ++this.turn
    const next: Next = (this.next = { group, index, zone: null, reply: null })
    const zone = (await window.api.unysField(group, index, null, [])) as FieldZone | null
    if (turn !== this.turn || !zone) return
    const same = this.field.zone?.matrix === zone.matrix
    const list = this.field.first(zone, zone.origin[0] + px, height, zone.origin[1] + py - TILE / 2, this.canvas.width, this.canvas.height).slice(0, FIRST_MAX)
    if (list.length) {
      const reply = (await window.api.unysField(group, index, list, same ? this.field.have() : [])) as FieldReply | null
      if (turn !== this.turn || !reply) return
      if (same) this.field.receive(reply) // envoyé petit à petit pendant que l'ancienne carte s'affiche encore
      else next.reply = reply
    }
    next.zone = zone
  }

  attach(scene: Phaser.Scene, read: (f: SceneFocus) => void, border: () => boolean, liftAt: FieldFocus['liftAt']): void {
    const next = this.next
    this.next = null
    this.turn++
    this.scene = null
    if (broken || !next?.zone) return this.show(false)
    try {
      this.field.setZone(next.zone)
      if (next.reply) this.field.receive(next.reply)
      this.field.upload(true)
    } catch {
      return this.fail()
    }
    this.here = { group: next.group, index: next.index }
    this.scene = scene
    this.read = read
    this.focus.liftAt = liftAt
    this.railGround.look = this.field.frame.front
    this.keys.reset()
    this.focus.shown = next.zone.camera.rails ? this.keys.shown : undefined
    this.count = 0
    void this.panels.fx.load(next.group, next.index).catch((e) => console.warn('Unys en 3D, effets :', e))
    this.frame() // tout de suite : un script peut commander la caméra avant la première image
    const rest = REST_MECH[next.zone.zone % 1024] // les étages sont des zones à part (zone + 1024 × étage)
    if (rest) void this.orders.mech([rest, 'rest'])
    scene.events.once('shutdown', () => {
      if (this.scene !== scene) return
      this.scene = null
      if (!border()) this.show(false) // passage d'un bord : la dernière image reste jusqu'à la carte suivante
    })
  }

  /** Commandes des scripts (caméra, secousse, mécanismes) : voir unysFieldOrders. Sans vue affichée, rien. */
  readonly orders: UnysFieldOrders = new UnysFieldOrders(() => (this.scene && !broken ? { field: this.field, here: this.here } : null))

  railKey(scene: Phaser.Scene, held: Direction | null, tx: number, ty: number, probe: RailProbe): Direction | null {
    const zone = this.field.zone
    if (scene !== this.scene || broken || !zone?.camera.rails) return held
    const g = this.railGround
    g.lines = zone.camera.rails.lines
    g.origin = zone.origin
    return this.keys.turn(g, held, tx, ty, liftOf(this.focus.hero as Phaser.GameObjects.Sprite), probe)
  }

  private frame = (): void => {
    const { scene, field, focus } = this
    const zone = field.zone
    if (!scene || !zone || broken) return
    const cam = scene.cameras.main
    if (!cam) return
    try {
      this.show(cam.visible)
      if (!cam.visible) return
      field.upload()
      this.read!(focus)
      this.moveDoors(zone, focus.doors)
      const s = focus.sprite, feet = s.y + focus.hop
      const lift = liftOf(s as Phaser.GameObjects.Sprite)
      let x = zone.origin[0] + s.x
      let z = zone.origin[1] + feet - TILE / 2
      let y = field.ground(x, z, heightOfLift(lift))
      const mech = field.mech
      mech.update(performance.now())
      if (mech.held) [x, y, z] = [mech.hero[0], mech.sunkView ? y : mech.hero[1], mech.hero[2]]
      this.orders.at(x, y, z)
      // caméra de scène en marche : ses propres valeurs, sans la glissade d'à plat
      const flat = field.script.active ? 0 : 1
      field.aim(x + focus.pan.x * flat, y, z + focus.pan.y * flat, this.canvas.width, this.canvas.height)
      field.panels.begin()
      mech.begin()
      this.panels.ms = performance.now()
      this.panels.fill(scene.children.list, cam.id, focus)
      const want = mech.drawSunk(field, y) || this.panels.wanted
      if (want) void this.orders.mech(want === RAFT_STAMP ? ['raft'] : ['actor', String(want)])
      if (focus.light) this.moveLight(focus.light, cam, zone, focus.hero)
      field.draw()
      this.shake(cam)
      if (++this.count % ASK_EVERY === 1) void this.ask()
      if (this.count % SWEEP_EVERY === 0) this.panels.sweep(SWEEP_EVERY)
    } catch (e) {
      console.warn('Unys en 3D, retour à plat :', e)
      this.fail()
    }
  }

  private doors: FieldDoor[] = []
  /** Les portes de la scène, en cases du monde ; les mêmes objets d'une image à l'autre. */
  private moveDoors(zone: FieldZone, list: readonly FieldDoor[] | undefined): void {
    this.doors.length = list?.length ?? 0
    for (let i = 0; i < this.doors.length; i++) {
      const d = (this.doors[i] ??= { x: 0, y: 0, open: false, at: 0 })
      d.x = list![i].x + zone.origin[0] / TILE
      d.y = list![i].y + zone.origin[1] / TILE
      d.open = list![i].open
      d.at = list![i].at
    }
    this.field.world.doors = this.doors
  }

  /** Noir des grottes : dessiné par Phaser autour du héros à plat, recentré sur le héros en 3D. */
  private moveLight(light: Phaser.GameObjects.Graphics, cam: Phaser.Cameras.Scene2D.Camera, zone: FieldZone, s: { x: number; y: number }): void {
    if (!light.visible) return
    const up = liftOf(s as Phaser.GameObjects.Sprite)
    const x = zone.origin[0] + s.x
    const z = zone.origin[1] + s.y - TILE / 2
    if (!projectField(this.field.frame, x, this.field.ground(x, z, heightOfLift(up)) + TILE / 2, z, this.spot)) return
    const k = cam.width / this.canvas.width
    light.setScrollFactor(0)
    light.setPosition((this.spot[0] * k - cam.width / 2) / cam.zoom + cam.width / 2 - s.x, (this.spot[1] * k - cam.height / 2) / cam.zoom + cam.height / 2 - (s.y - TILE / 2 - up))
  }

  /** Secousses demandées par les scripts : le même décalage que Phaser donne à sa vue. */
  private shaken = false
  private shake(cam: Phaser.Cameras.Scene2D.Camera): void {
    const e = cam.shakeEffect as unknown as { isRunning: boolean; _offsetX: number; _offsetY: number }
    const on = e.isRunning && !this.field.script.shakes // secousse de la ROM jouée par la caméra elle-même
    if (!on && !this.shaken) return
    this.shaken = on
    const k = this.canvas.offsetWidth / cam.width
    this.canvas.style.transform = on ? `translate(${e._offsetX * k}px, ${e._offsetY * k}px)` : ''
  }

  private async ask(): Promise<void> {
    if (this.asking || this.field.busy) return
    const list = this.field.missing()
    if (!list.length) return
    this.asking = true
    const { zone } = this.field
    try {
      const reply = (await window.api.unysField(this.here.group, this.here.index, list.slice(0, ASK_MAX), this.field.have())) as FieldReply | null
      if (this.field.zone?.matrix !== zone?.matrix) return
      if (reply) this.field.receive(reply)
      else this.fail()
    } catch {
      this.fail()
    } finally {
      this.asking = false
    }
  }

  /** Panne : tout ce qui était caché à Phaser revient, l'image à plat reprend. */
  private fail = (): void => {
    broken = true
    this.show(false)
    const cam = this.scene?.cameras?.main
    if (cam) for (const o of this.scene!.children.list) o.cameraFilter &= ~cam.id
    this.focus.light?.setScrollFactor(1).setPosition(0, 0)
    this.scene = null
  }

  private dispose = (): void => {
    this.show(false)
    this.scene = null
    this.canvas.removeEventListener('webglcontextlost', this.fail)
    this.game.scale?.off('resize', this.place)
    this.game.events.off('prerender', this.frame)
    this.field.dispose()
    this.canvas.remove()
    if (view === this) view = null
  }
}
