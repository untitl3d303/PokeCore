// Vue en 3D d'Unys, sans Phaser : la zone, ses blocs chargés, et une image à la demande. Assemble le calcul
// (shared/ds3d/field*) et la couche WebGL (unysFieldGl). Servie par unysFieldScene pendant le jeu.
import { newFieldCam } from '@shared/ds3d/fieldCamera'
import { FieldEase, railFieldCamera } from '@shared/ds3d/fieldRail'
import { FieldScriptCam } from '@shared/ds3d/fieldScriptCam'
import { GAME_FPS } from '@shared/ds3d/fieldAnim'
import { fieldGroundAt } from '@shared/ds3d/fieldGround'
import { FieldLighting } from '@shared/ds3d/fieldLight'
import type { FieldModel, FieldReply, FieldTexture, FieldZone } from '@shared/ds3d/fieldPack'
import { FieldPanels } from '@shared/ds3d/fieldPanels'
import { aimField, FieldWorld, fieldWanted, newFieldFrame } from '@shared/ds3d/fieldView'
import { FieldMechView } from './unysFieldMech'
import { UnysFieldGl, type FieldSky, type GpuModel } from './unysFieldGl'

const AHEAD = 96 // blocs demandés un peu avant d'entrer dans la vue
const KEEP = 640 // et gardés un peu après
const UPLOAD_MS = 3 // temps donné à l'envoi, par image
const NO_SHIFT = [0, 0, 0]

export class UnysField {
  readonly gl: UnysFieldGl
  readonly world = new FieldWorld<GpuModel>()
  readonly panels = new FieldPanels()
  readonly frame = newFieldFrame()
  readonly cam = newFieldCam()
  zone: FieldZone | null = null
  readonly script = new FieldScriptCam()
  readonly mech = new FieldMechView(this.world.extras)
  private ease = new FieldEase()
  private lighting = new FieldLighting()
  private sky: FieldSky = { light: this.lighting.now, air: null, hour: 12 }
  private clock = new Date()
  private wanted: number[] = []
  private kept: number[] = []
  // reçu, pas encore envoyé à la carte graphique
  private textures: FieldTexture[] = []
  private models: FieldModel[] = []
  private replies: FieldReply[] = []

  constructor(canvas: HTMLCanvasElement) {
    this.gl = new UnysFieldGl(canvas)
  }

  /** Nouvelle zone. La même matrice garde ses blocs : aucun chargement visible en passant d'une zone à sa voisine. */
  setZone(z: FieldZone): void {
    if (this.zone?.matrix !== z.matrix) this.clear()
    this.zone = z
    this.ease.reset()
    this.script.reset()
    this.mech.reset()
    this.sky.air = z.air
    this.lighting.set(z.air)
  }

  clear(): void {
    this.textures.length = this.models.length = this.replies.length = 0
    for (const { block } of [...this.world.blocks.values()]) this.drop(block.bx, block.bz)
  }
  private drop(bx: number, bz: number): void {
    this.world.dropBlock(bx, bz, (gpu) => this.gl.dropModel(gpu))
  }

  /** Ce que la carte graphique a déjà : à ne pas renvoyer. */
  have = (): string[] => [...this.world.models(), ...this.gl.textures()]

  receive(r: FieldReply): void {
    this.textures.push(...r.textures)
    this.models.push(...r.models)
    this.replies.push(r)
  }

  /** Des blocs reçus attendent encore d'être envoyés. */
  get busy(): boolean {
    return this.replies.length > 0
  }

  /** Blocs à charger avant de montrer une zone, pour un héros en (x, y, z) : paires, sans ceux déjà là. */
  first(zone: FieldZone, x: number, y: number, z: number, w: number, h: number): [number, number][] {
    const same = this.zone?.matrix === zone.matrix
    const cam = newFieldCam()
    const frame = newFieldFrame()
    railFieldCamera(zone.camera, x, y, z, cam)
    aimField(frame, cam, w, h)
    const list: number[] = []
    fieldWanted(frame, cam.target, zone.block, zone.width, zone.height, AHEAD, list)
    return pairs(list, (bx, bz) => !same || !this.world.hasBlock(bx, bz))
  }

  /** Envoie ce qui est reçu, un peu à chaque image ; `all` : tout de suite. */
  upload(all = false): void {
    const end = performance.now() + UPLOAD_MS
    while (all || performance.now() < end) {
      const t = this.textures.shift()
      if (t) {
        this.gl.addTexture(t)
        continue
      }
      const m = this.models.shift()
      if (m) {
        if (!this.world.has(m.id) && m.textures.every((x) => this.gl.hasTexture(x.id)) && m.anims.every((a) => a.every((t) => t.textures?.every(this.gl.hasTexture) ?? true))) this.world.addModel(m, this.gl.addModel(m))
        continue
      }
      const r = this.replies.shift()
      if (!r) return
      // modèle oublié entre la demande et la réponse : le bloc sera redemandé
      for (const b of r.blocks) if (b.models.every(this.world.has)) this.world.addBlock(b)
    }
  }

  /** Hauteur du sol, la plus proche de `near`. */
  ground = (x: number, z: number, near: number): number => {
    const head = this.mech.ground(x, z, near)
    return !Number.isNaN(head) ? head : this.zone ? fieldGroundAt(this.world.blockAt, this.zone.block, x, z, near) : near
  }

  /** Place la caméra pour un héros en (x, y, z) ; `w` x `h` = pixels de l'image. */
  aim(x: number, y: number, z: number, w: number, h: number, ms = performance.now()): void {
    if (!this.zone) return
    railFieldCamera(this.zone.camera, x, y, z, this.cam)
    if (this.zone.camera.rails) this.ease.apply(this.cam, x, y, z)
    this.script.follow(this.cam, this.zone.camera.setup.follow ? this.zone.camera.setup.target : NO_SHIFT)
    this.script.apply(this.cam, ms)
    recoil(this.cam, this.mech.zoom(ms))
    aimField(this.frame, this.cam, w, h)
  }

  /** Blocs à demander pour cette vue, le plus proche d'abord. Oublie les plus lointains. */
  missing(): [number, number][] {
    const z = this.zone
    if (!z) return []
    fieldWanted(this.frame, this.cam.target, z.block, z.width, z.height, KEEP, this.kept)
    if (this.world.blocks.size > this.kept.length / 2)
      for (const { block } of [...this.world.blocks.values()]) if (!inPairs(this.kept, block.bx, block.bz)) this.drop(block.bx, block.bz)
    fieldWanted(this.frame, this.cam.target, z.block, z.width, z.height, AHEAD, this.wanted)
    return pairs(this.wanted, (bx, bz) => !this.world.hasBlock(bx, bz))
  }

  /** Dessine ; les panneaux ont été ajoutés dans `panels` après `aim`. */
  draw(ms = performance.now(), now?: number): void {
    // l'heure de la machine, comme le reste d'Unys
    this.clock.setTime(now ?? Date.now())
    const hour = this.clock.getHours()
    this.sky.hour = hour
    this.lighting.update(hour * 3600 + this.clock.getMinutes() * 60 + this.clock.getSeconds(), ms)
    this.world.ms = ms
    this.world.frame = Math.floor((ms * GAME_FPS) / 1000)
    this.world.collect(this.frame)
    this.gl.draw(this.frame, this.world, this.panels, this.sky)
  }

  dispose(): void {
    this.gl.dispose()
  }
}

/** Éloigne l'œil de ce qu'il regarde, de `by` unités. */
function recoil(cam: { eye: Float64Array; target: Float64Array; far: number }, by: number): void {
  if (!by) return
  const d = Math.hypot(cam.eye[0] - cam.target[0], cam.eye[1] - cam.target[1], cam.eye[2] - cam.target[2]) || 1
  for (let k = 0; k < 3; k++) cam.eye[k] += ((cam.eye[k] - cam.target[k]) * by) / d
  cam.far += by
}

function pairs(list: readonly number[], keep: (bx: number, bz: number) => boolean): [number, number][] {
  const out: [number, number][] = []
  for (let i = 0; i < list.length; i += 2) if (keep(list[i], list[i + 1])) out.push([list[i], list[i + 1]])
  return out
}
function inPairs(list: number[], x: number, z: number): boolean {
  for (let i = 0; i < list.length; i += 2) if (list[i] === x && list[i + 1] === z) return true
  return false
}
