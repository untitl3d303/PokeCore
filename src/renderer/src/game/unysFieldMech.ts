// Mécanismes d'Unys dans la vue en 3D : morceaux de statue posés hors des blocs, trajet du héros sur la courbe de la ROM,
// hauteur des têtes, nénuphars sous les habitants qui les portent à plat,
// habitants faits d'un modèle. Sans Phaser : sert aussi aux images d'essai.
import { CAM_FPS } from '@shared/ds3d/fieldScriptCam'
import { stagePose } from '@shared/unysStadiumStage'
import type { FieldMech, FieldMechItem } from '@shared/ds3d/fieldMech'
import type { FieldExtra } from '@shared/ds3d/fieldView'

const TILE = 16
const STAMPS = 100 // à partir de cette clé : modèles posés par les panneaux (nénuphar 100, habitants par leur numéro)
export const RAFT_STAMP = STAMPS
const SUNK = 26 // enfoncement d'un rocher tombé dans son trou
const NEAR = 40 // écart de hauteur au plus entre deux tours pour le même trajet

export class FieldMechView {
  private items = new Map<number, FieldMechItem>()
  private stamps = new Map<number, FieldMechItem>()
  private extras: FieldExtra[] = []
  private size = 0
  private stamped = 0
  private path: number[] = []
  private spin = 0
  private riders: number[][] = []
  private recoil: [number, number, number] | null = null
  private frame = 0
  private stands = new Map<string, number[]>()
  private start = 0
  private riding = false
  private sunk: [number, number, number][] = [] // rochers tombés : [apparence, case x, case z] du monde
  /** Trajet en cours ou à peine fini : le héros est ici et non sous son image à plat. */
  readonly hero = new Float64Array(3)
  held = false
  hidden = false
  sunkView = false // monte-charge sous le sol : la caméra reste en haut

  constructor(private list: FieldExtra[]) {}

  reset(): void {
    this.items.clear()
    this.stands.clear()
    this.stamps.clear()
    this.path = []
    this.riders = []
    this.recoil = null
    this.sunk.length = 0
    this.held = this.riding = this.hidden = this.sunkView = false
    this.list.length = 0
  }

  sink(code: number, tx: number, tz: number): void {
    if (!this.sunk.some((s) => s[1] === tx && s[2] === tz)) this.sunk.push([code, tx, tz])
  }

  /** Les rochers tombés, posés dans leur trou ; rend l'apparence dont le modèle manque encore, ou 0. */
  drawSunk(ground: { ground(x: number, z: number, near: number): number }, near: number): number {
    let want = 0
    for (const [code, tx, tz] of this.sunk) {
      const x = tx * TILE + TILE / 2
      const z = tz * TILE + TILE / 2
      if (this.stamps.has(code)) this.stamp(code, x, ground.ground(x, z, near) - SUNK, z)
      else want = code
    }
    return want
  }

  /** Garde le héros où il est, le temps que le trajet arrive. */
  hold(x: number, y: number, z: number): void {
    this.hero.set([x, y, z])
    this.held = true
    this.path = []
    this.riders = []
  }
  release(): void {
    this.held = this.riding = this.hidden = this.sunkView = false
    this.riders = []
  }

  /** Un personnage resté sur sa case de départ suit son morceau : sa place à l'instant montré, sinon null. */
  rider(x: number, z: number, out: Float64Array): boolean {
    for (const r of this.riders) {
      if (Math.abs(r[0] - x) >= TILE / 2 || Math.abs(r[2] - z) >= TILE / 2) continue
      const at = Math.min(this.frame, r.length / 3 - 1) * 3
      for (let k = 0; k < 3; k++) out[k] = r[at + k]
      return true
    }
    return false
  }

  /** Recul de la caméra pendant le trajet (unités). */
  zoom(ms: number): number {
    if (!this.recoil) return 0
    const [delta, inFrames, outFrames] = this.recoil
    const f = ((ms - this.start) * CAM_FPS) / 1000
    const end = this.path.length / 3 - 1
    return delta * Math.max(0, Math.min(1, f / inFrames, 1 - (f - end) / outFrames))
  }

  /** Modèles à poser plus tard (`stamp`). */
  keep(items: readonly FieldMechItem[]): void {
    for (const i of items) this.stamps.set(i.key, i)
  }

  /** Pose un morceau du stade (ou le retire) sans toucher au reste. */
  stage(key: number, item: FieldMechItem | null): void {
    if (item) this.items.set(key, item)
    else this.items.delete(key)
  }

  /** Reçu du fil du décor ; rend la durée du trajet en millisecondes. */
  apply(m: FieldMech, ms: number): number {
    for (const i of m.items) {
      if (i.key >= STAMPS) this.stamps.set(i.key, i)
      else this.items.set(i.key, i)
    }
    if (m.stands.length) {
      this.stands.clear()
      for (let i = 0; i + 2 < m.stands.length; i += 3) {
        const key = `${m.stands[i]},${m.stands[i + 1]}`
        const at = this.stands.get(key)
        if (at) at.push(m.stands[i + 2])
        else this.stands.set(key, [m.stands[i + 2]])
      }
    }
    this.path = m.path
    this.spin = m.spin ?? 0
    this.riders = m.riders ?? []
    this.recoil = m.zoom ?? null
    this.start = ms
    this.riding = m.path.length > 3
    this.hidden = !!m.hide
    this.sunkView = !!m.climb?.some((y) => y < 0)
    return this.riding ? ((m.path.length / 3 - 1) * 1000) / CAM_FPS : (this.spin * 1000) / CAM_FPS
  }

  /** Hauteur d'une tête de statue sous ces pieds, ou NaN. Le premier de la liste est là maintenant. */
  ground(x: number, z: number, near: number): number {
    const at = this.stands.get(`${Math.floor(x / TILE)},${Math.floor(z / TILE)}`)
    if (!at) return NaN
    for (const y of at) if (Math.abs(y - near) < NEAR) return y
    return at[0]
  }

  has(key: number): boolean {
    return this.stamps.has(key)
  }

  /** À appeler avant de remplir les panneaux : les modèles posés de l'image précédente sont oubliés. */
  begin(): void {
    this.stamped = 0
  }

  /** Un modèle posé (nénuphar, habitant) en (x, z), le sol ou l'eau à `y` ; son décalage s'ajoute. */
  stamp(key: number, x: number, y: number, z: number, pose = 0): void {
    const item = this.stamps.get(key)
    if (item) this.push(this.items.size + this.stamped++, item, x + item.x, y + item.y, z + item.z, pose)
  }

  private push(at: number, i: FieldMechItem, x: number, y: number, z: number, pose: number): void {
    const e = (this.extras[at] ??= { id: '', x: 0, y: 0, z: 0, pose: 0 })
    e.id = i.id
    e.x = x
    e.y = y
    e.z = z
    e.pose = pose
    this.list[at] = e
    this.size = Math.max(this.size, at + 1)
  }

  /** Pose des statues et place du héros à l'instant `ms` ; les modèles des panneaux sont ajoutés ensuite. */
  update(ms: number): void {
    this.size = 0
    const n = this.spin || this.path.length / 3
    const frame = (this.frame = n > 1 ? Math.min(n - 1, Math.floor(((ms - this.start) * CAM_FPS) / 1000 + 1e-6)) : 0)
    const done = n > 1 ? frame / (n - 1) : 1
    let at = 0
    for (const [key, i] of this.items) {
      // ce qui n'existe que le temps du trajet (le cocon) suit sa piste, puis s'en va
      const t = i.track
      if (t && frame >= n - 1 && !i.stay) {
        this.items.delete(key)
        continue
      }
      const k = t ? Math.min(frame, t.length / 3 - 1) * 3 : 0
      if (i.play) { // stade : ni avant son heure, ni après
        const pose = stagePose(i.play, i.poses, ms)
        if (pose >= 0) this.push(at++, i, i.x, i.y, i.z, pose)
        continue
      }
      this.push(at++, i, t ? t[k] : i.x, t ? t[k + 1] : i.y, t ? t[k + 2] : i.z, i.loop ? Math.floor((((ms * CAM_FPS) / 1000) % i.loop) * i.poses / i.loop) : i.poses > 1 ? Math.floor(done * (i.poses - 1) + 1e-6) : 0)
    }
    this.list.length = this.size
    if (this.riding) {
      this.held = true
      for (let k = 0; k < 3; k++) this.hero[k] = this.path[frame * 3 + k]
    }
  }
}
