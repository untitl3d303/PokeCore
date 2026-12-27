// Effets des cases dans la vue en 3D d'Unys : reflet du personnage sur l'eau et les sols miroirs, herbe qui bouge sous ses
// pas, feuilles soulevées. Ajoutés aux panneaux au fil des personnages ; sans Phaser (sert aussi aux images d'essai).
import { GAME_FPS } from '@shared/ds3d/fieldAnim'
import type { FieldMech } from '@shared/ds3d/fieldMech'
import { newPanel, type Panel } from '@shared/ds3d/fieldPanels'
import * as T from '@shared/ds3d/fieldTiles'
import type { UnysField } from './unysField'

const TILE = 16
const OLD = -1e9
const LEAF_FRAMES = 30 // durée de l'animation des feuilles
const LEAVES = 8 // tas soulevés en même temps, au plus

/** Ce qu'on retient d'un personnage : ses deux dernières cases et l'heure où il y est entré. */
interface Walker {
  k1: number
  t1: number
  k2: number
  t2: number
}

export class UnysFieldFx {
  ms = 0
  private walkers = new WeakMap<object, Walker>()
  private grass: ({ image: CanvasImageSource; source: object }[] | undefined)[] = []
  private leaves = Array.from({ length: LEAVES }, () => ({ x: 0, y: 0, z: 0, dir: 0, start: OLD }))
  private next = 0
  private panel: Panel = newPanel()
  private loaded = ''

  /** `picture` : rang d'une image sur la carte graphique (unysFieldPanels). */
  constructor(
    private field: UnysField,
    private picture: (source: object) => number
  ) {}

  /** Demande les images et le modèle des effets, une fois par zone et saison. */
  async load(group: number, index: number): Promise<void> {
    const zone = this.field.zone
    if (!zone || this.loaded === `${zone.matrix}:${zone.zone}`) return
    this.loaded = `${zone.matrix}:${zone.zone}`
    this.walkers = new WeakMap()
    for (const l of this.leaves) l.start = OLD
    const reply = (await window.api.unysField(group, index, null, ['fx', ...this.field.have()])) as unknown as FieldMech | null
    if (reply && this.field.zone === zone) this.receive(reply)
  }

  receive(reply: FieldMech): void {
    this.field.receive({ blocks: [], models: reply.models, textures: reply.textures })
    this.field.upload(true)
    this.field.mech.keep(reply.items)
    this.grass = (reply.grass ?? []).map((g) =>
      g.faces.map((rgba) => {
        const image = document.createElement('canvas')
        image.width = g.w
        image.height = g.h
        image.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(rgba), g.w, g.h), 0, 0)
        return { image, source: { image } }
      })
    )
  }

  private tile(tx: number, tz: number): number {
    return T.fieldTileAt(this.field.world.blockAt, this.field.zone!.block, tx, tz)
  }

  /** Après le panneau `p` d'un personnage tourné vers `dir` : son reflet, l'herbe et les feuilles de ses cases. */
  actor(who: object, p: Panel, dir: number): void {
    const zone = this.field.zone
    if (!zone?.block) return
    this.reflect(p)
    const fx = p.x / TILE - 0.5
    const fz = p.z / TILE - 0.5
    const x0 = Math.floor(fx + 0.01)
    const z0 = Math.floor(fz + 0.01)
    const x1 = Math.ceil(fx - 0.01)
    const z1 = Math.ceil(fz - 0.01)
    this.step(who, x0, z0, p.y, dir)
    if (x1 !== x0 || z1 !== z0) this.step(who, x1, z1, p.y, dir)
  }

  private step(who: object, tx: number, tz: number, near: number, dir: number): void {
    const tile = this.tile(tx, tz)
    const leaves = tile >> 8 === T.TILE_LEAVES
    const grass = tile & T.TILE_GRASS
    let w = this.walkers.get(who)
    const key = tz * 65536 + tx
    const first = !w
    if (!w) this.walkers.set(who, (w = { k1: key, t1: OLD, k2: -1, t2: OLD }))
    let since = w.k1 === key ? w.t1 : w.k2 === key ? w.t2 : NaN
    if (Number.isNaN(since)) {
      w.k2 = w.k1
      w.t2 = w.t1
      w.k1 = key
      w.t1 = since = this.ms
      if (leaves && !first) this.kick(tx, tz, near, dir)
    }
    if (!grass) return
    const x = tx * TILE + TILE / 2
    const z = tz * TILE + TILE / 2
    const kind = T.grassKind(tile >> 8, this.field.zone!.season ?? 0)
    const faces = this.grass[kind]
    if (!faces?.length) return
    const age = Math.floor(((this.ms - since) * GAME_FPS) / 1000)
    const face = faces[Math.min(faces.length - 1, T.grassFace(kind, age))]
    const g = this.panel
    g.x = x
    g.y = this.field.ground(x, z, near) + T.GRASS_LIFT
    g.z = z - T.GRASS_NORTH
    g.row = z + T.GRASS_NORTH
    g.left = g.bottom = -T.GRASS_HALF
    g.right = g.top = T.GRASS_HALF
    g.u0 = g.v0 = 0
    g.u1 = g.v1 = 1
    g.r = g.g = g.b = g.a = 1
    g.over = false
    g.texture = this.picture(face.source)
    if (g.texture >= 0) this.field.panels.add(this.field.frame, g)
  }

  /** Le même panneau, retourné sous le sol : le sol de la ROM, translucide, est dessiné par-dessus. */
  private reflect(p: Panel): void {
    const tx = Math.floor(p.x / TILE)
    const tz = Math.floor(p.z / TILE)
    const here = this.tile(tx, tz)
    const drop = T.reflectDrop(here, this.tile(tx, tz + 1))
    if (!drop) return
    const g = this.panel
    Object.assign(g, p)
    g.x = p.x + (p.x - this.field.cam.target[0]) * T.REFLECT_OUT
    g.y = p.y + drop
    g.z = p.z + T.REFLECT_SOUTH
    g.row = p.row + T.REFLECT_SOUTH
    if (drop < -30) {
      // dans l'eau : la largeur ondule
      const half = ((p.right - p.left) / 2) * T.reflectWidth(this.field.world.frame)
      const mid = (p.right + p.left) / 2
      g.left = mid - half
      g.right = mid + half
    }
    g.top = p.bottom + (p.top - p.bottom) * T.REFLECT_HEIGHT
    g.v0 = p.v1
    g.v1 = p.v0
    this.field.panels.add(this.field.frame, g)
  }

  private kick(tx: number, tz: number, near: number, dir: number): void {
    const l = this.leaves[this.next++ % LEAVES]
    l.x = tx * TILE + TILE / 2
    l.z = tz * TILE + TILE / 2
    l.y = this.field.ground(l.x, l.z, near)
    l.dir = dir
    l.start = this.ms
  }

  /** Les tas de feuilles en l'air ; à appeler après `mech.begin`. */
  draw(): void {
    for (const l of this.leaves) {
      const age = ((this.ms - l.start) * GAME_FPS) / 1000
      if (age < LEAF_FRAMES) this.field.mech.stamp(T.LEAF_KEY + l.dir, l.x, l.y, l.z, Math.floor(age / 2))
    }
  }
}
