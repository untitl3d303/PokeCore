// Décor chargé de la vue d'exploration et ce qu'on en voit à chaque image : un lot par modèle, les portes ouvertes et les
// modèles des mécanismes à part. Calcul pur, sans objet neuf à chaque image (suite de fieldView).
import { doorPose, loopPose, type FieldDoor } from './fieldAnim'
import type { FieldBlock, FieldModel } from './fieldPack'
import { boxInField, type FieldFrame } from './fieldView'

// ---- Décor chargé et ce qu'on en voit
interface Known<M> {
  model: FieldModel
  gpu: M // ce que la couche graphique a rangé pour lui
  uses: number // blocs qui le posent
  seen: number // poses visibles à cette image
  at: Float32Array // leurs places, depuis l'œil
}
interface Placed<M> {
  block: FieldBlock
  list: Known<M>[]
  box: Float64Array
}
export interface FieldBatch<M> {
  gpu: M
  model: FieldModel
  first: number // première pose dans `poses`
  count: number
  pose: number // modèle articulé : la pose à dessiner
}
/** Modèle posé hors des blocs (mécanismes) : place dans le monde et image à montrer. */
export interface FieldExtra { id: string; x: number; y: number; z: number; pose: number }
export interface FieldStats {
  blocks: number
  poses: number
  calls: number
  triangles: number
}

/** Blocs en mémoire et liste de dessin. `M` = la place d'un modèle sur la carte graphique. */
export class FieldWorld<M> {
  readonly blocks = new Map<string, Placed<M>>()
  private known = new Map<string, Known<M>>()
  private pool: FieldBatch<M>[] = []
  /** Résultat de `collect` : les `size` premiers lots, et les places (x y z depuis l'œil) qu'ils citent. */
  batches: FieldBatch<M>[] = []
  size = 0
  poses = new Float32Array(3 * 512)
  readonly stats: FieldStats = { blocks: 0, poses: 0, calls: 0, triangles: 0 }

  has = (id: string): boolean => this.known.has(id)
  hasBlock = (bx: number, bz: number): boolean => this.blocks.has(`${bx},${bz}`)
  models = (): string[] => [...this.known.keys()]
  blockAt = (bx: number, bz: number): FieldBlock | undefined => this.blocks.get(`${bx},${bz}`)?.block

  addModel(model: FieldModel, gpu: M): void {
    if (!this.known.has(model.id)) this.known.set(model.id, { model, gpu, uses: 0, seen: 0, at: new Float32Array(3 * 4) })
  }

  addBlock(block: FieldBlock): void {
    const key = `${block.bx},${block.bz}`
    if (this.blocks.has(key)) return
    const box = new Float64Array([Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity])
    const list = block.models.map((id, i) => {
      const k = this.known.get(id)
      if (!k) throw new Error(`décor 3D : modèle ${id} absent`)
      k.uses++
      for (let n = 0; n < 3; n++) {
        box[n] = Math.min(box[n], k.model.box[n] + block.at[i * 3 + n])
        box[n + 3] = Math.max(box[n + 3], k.model.box[n + 3] + block.at[i * 3 + n])
      }
      return k
    })
    this.blocks.set(key, { block, list, box })
  }

  /** Oublie un bloc ; `free` reçoit les modèles que plus personne ne pose. */
  dropBlock(bx: number, bz: number, free: (gpu: M, model: FieldModel) => void): void {
    const key = `${bx},${bz}`
    const b = this.blocks.get(key)
    if (!b) return
    this.blocks.delete(key)
    for (const k of b.list)
      if (--k.uses === 0) {
        this.known.delete(k.model.id)
        free(k.gpu, k.model)
      }
  }

  readonly extras: FieldExtra[] = []

  /** Portes commandées par le jeu, l'heure d'affichage et l'image du jeu en cours. */
  doors: readonly FieldDoor[] = []
  ms = 0
  frame = 0
  private moving: { known: Known<M>; x: number; y: number; z: number; pose: number }[] = []
  private movingSize = 0

  /** La porte posée en `i` dans ce bloc, si le jeu l'a ouverte ou la referme. */
  private opened(block: FieldBlock, i: number, k: Known<M>): number {
    const poses = k.model.poses
    if (!poses?.door || !this.doors.length) return 0
    for (const d of block.doors) {
      if (d.at !== i) continue
      for (const o of this.doors) if (o.y === d.y && Math.abs(o.x - d.x) <= 1) return doorPose(poses, o, this.ms)
    }
    return 0
  }

  private lot(k: Known<M>, pose: number): FieldBatch<M> {
    const lot = (this.pool[this.size] ??= { gpu: k.gpu, model: k.model, first: 0, count: 0, pose: 0 })
    lot.gpu = k.gpu
    lot.model = k.model
    lot.pose = pose
    this.batches[this.size++] = lot
    return lot
  }

  /** Ce qui se voit : un lot par modèle, avec ses poses ; une porte ouverte a son lot à elle. */
  collect(f: FieldFrame): void {
    const { stats } = this
    stats.blocks = stats.poses = stats.calls = stats.triangles = 0
    this.size = this.movingSize = 0
    for (const { block, list, box: b } of this.blocks.values()) {
      if (!list.length || !boxInField(f, b[0], b[1], b[2], b[3], b[4], b[5])) continue
      stats.blocks++
      const { at } = block
      for (let i = 0; i < list.length; i++) {
        const k = list[i]
        const x = at[i * 3]
        const y = at[i * 3 + 1]
        const z = at[i * 3 + 2]
        const m = k.model.box
        if (!boxInField(f, x + m[0], y + m[1], z + m[2], x + m[3], y + m[4], z + m[5])) continue
        const open = this.opened(block, i, k)
        if (open) {
          const m2 = (this.moving[this.movingSize++] ??= { known: k, x: 0, y: 0, z: 0, pose: 0 })
          m2.known = k
          m2.pose = open
          m2.x = x - f.eye[0]
          m2.y = y - f.eye[1]
          m2.z = z - f.eye[2]
          stats.poses++
          continue
        }
        if (k.seen === 0) this.lot(k, k.model.poses ? loopPose(k.model.poses, this.frame) : 0)
        if (k.seen * 3 + 3 > k.at.length) {
          const more = new Float32Array(k.at.length * 2)
          more.set(k.at)
          k.at = more
        }
        k.at[k.seen * 3] = x - f.eye[0]
        k.at[k.seen * 3 + 1] = y - f.eye[1]
        k.at[k.seen * 3 + 2] = z - f.eye[2]
        k.seen++
        stats.poses++
      }
    }
    for (const e of this.extras) {
      const k = this.known.get(e.id)
      if (!k) continue // pas encore envoyé
      const m = (this.moving[this.movingSize++] ??= { known: k, x: 0, y: 0, z: 0, pose: 0 })
      m.known = k
      m.pose = e.pose
      m.x = e.x - f.eye[0]
      m.y = e.y - f.eye[1]
      m.z = e.z - f.eye[2]
      stats.poses++
    }
    if (stats.poses * 3 > this.poses.length) this.poses = new Float32Array(stats.poses * 6)
    let first = 0
    for (let i = 0; i < this.size; i++) {
      const lot = this.batches[i]
      const k = this.known.get(lot.model.id)!
      for (let n = 0; n < k.seen * 3; n++) this.poses[first * 3 + n] = k.at[n]
      lot.first = first
      lot.count = k.seen
      first += k.seen
      this.count(lot)
      k.seen = 0
    }
    for (let i = 0; i < this.movingSize; i++) {
      const m = this.moving[i]
      const lot = this.lot(m.known, m.pose)
      this.poses[first * 3] = m.x
      this.poses[first * 3 + 1] = m.y
      this.poses[first * 3 + 2] = m.z
      lot.first = first++
      lot.count = 1
      this.count(lot)
    }
  }

  private count(lot: FieldBatch<M>): void {
    const { solid, clear } = lot.model
    if (solid.count) this.stats.calls++
    if (clear.count) this.stats.calls++
    this.stats.triangles += ((solid.count + clear.count) / 3) * lot.count
  }
}
