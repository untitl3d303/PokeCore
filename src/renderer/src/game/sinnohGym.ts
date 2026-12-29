// Arène de Sinnoh dans la scène de carte : l'état du mécanisme réécrit la collision (et la hauteur à Verchamps),
// puis se dessine par-dessus le décor. L'état repart de zéro à chaque entrée, comme sur DS.
import { elevationAt, startElevation } from '@shared/elevation'
import { GYM_WATER, gymBlocked, gymDoors, gymElevations, gymHeights, gymIce, gymIceMs, gymInit, gymJump, gymMarks, gymPress, gymPush, gymStep, gymWalls, type Cell, type GymData, type GymState, type Mark } from '@shared/sinnohGym'

import { GYM_LIFT } from '@shared/sinnohGymArt'
import { gymRoom, gymShare, type GymShared } from '@shared/coop/gymSync'
import { gymCanLeave, gymWaterStart } from '@shared/sinnohGymEscape'
import { getGymSync } from '../net/gymSync'
import { FLOOR_H, rideMs } from '@shared/sinnohGymLift'
import { SinnohGymView, type GymCast, type ViewScene } from './sinnohGymView'

const TILE = 16

export interface SinnohGymMap {
  width: number
  height: number
  collision: number[]
  elevations?: number[]
  walls?: number[] // bords infranchissables
  lift?: number[] // pixels dont les personnages sont remontés
  liftOver?: number[]
  warps: { x: number; y: number; group: number; index: number; warpId: number }[]
}

export interface GymScene {
  add: { graphics(): { clear(): unknown; setDepth(d: number): unknown; fillStyle(c: number, a?: number): unknown; fillRect(x: number, y: number, w: number, h: number): unknown; fillCircle(x: number, y: number, r: number): unknown; lineStyle(w: number, c: number, a?: number): unknown; strokeCircle(x: number, y: number, r: number): unknown; strokeRect(x: number, y: number, w: number, h: number): unknown } }
}

type Paint = ReturnType<GymScene['add']['graphics']>

export function paintMark(g: Paint, m: Mark): void {
  const [x, y, w, h] = [m.x * TILE, m.y * TILE, m.w * TILE, m.h * TILE]
  const box = (color: number, alpha: number, line: number, pad = 1): void => {
    g.fillStyle(color, alpha)
    g.fillRect(x + pad, y + pad, w - 2 * pad, h - 2 * pad)
    g.lineStyle(1, line, 1)
    g.strokeRect(x + pad, y + pad, w - 2 * pad, h - 2 * pad)
  }
  const disc = (color: number, r: number, line: number): void => {
    g.fillStyle(color, 1)
    g.fillCircle(x + 8, y + 8, r)
    g.lineStyle(2, line, 1)
    g.strokeCircle(x + 8, y + 8, r)
  }
  if (m.kind === 'mur') box(0x404858, 0.85, 0x101018)
  else if (m.kind === 'sol') box(0xf8f8f8, 0.3, 0xffffff, 0)
  else if (m.kind === 'eau') box(0x3890f0, 0.45, 0x2060c0, 0)
  else if (m.kind === 'plateforme') box(0xf0d060, 0.6, 0x806020)
  else if (m.kind === 'sac') disc(0xc03830, 6, 0x601810)
  else {
    disc(0x303030, 7, 0x000000)
    disc(0x909090, 3, 0x000000)
  }
}

/** Verchamps : niveau d'eau gardé dans la partie, et case où le joueur apparaît. */
export interface GymWaterMemory {
  start: Cell
  get(): number | undefined
  set(level: number): void
}

/** Trajet sur une plateforme de Joliberges : case d'arrivée (la même en montant) et durée. */
export interface GymRide { to: Cell; ms: number }

/** Ce que la scène de carte prête à l'arène quand on joue à plusieurs. */
export interface GymLink {
  at(): [number, number]
  idle(): boolean // ni en marche ni occupé
  carry(x: number, y: number): void // le joueur est emporté jusqu'à cette case
  ride(r: GymRide): void // et par une plateforme
  settle(): void // sa hauteur suit le sol (niveau d'eau)
  home: [number, number] // case devant l'entrée
  presses: Map<string, number> // cases à bouton
}

export class SinnohGym {
  private state: GymState
  private base: { collision: number[]; elevations?: number[] }
  private paint: Paint
  private hid = new Set<number>()
  private riding = false
  private view: SinnohGymView | null = null

  constructor(private scene: GymScene, private map: SinnohGymMap, private data: GymData, private show: (localId: number, visible: boolean) => void, private shown: (localId: number) => boolean, saved: number, entryY: number, taken: (x: number, y: number) => boolean = () => false, private water?: GymWaterMemory, cast?: GymCast) {
    // les murs d'origine sont gardés à part : le tableau reçu (carte en cache) n'est jamais modifié
    const kept = map as SinnohGymMap & { gymBase?: { collision: number[]; elevations?: number[] }; gymWarps?: SinnohGymMap['warps'] }
    this.base = kept.gymBase ??= { collision: map.collision, elevations: map.elevations }
    this.state = gymInit(data, saved, entryY)
    if (data.kind === 'pastoria' && water && map.warps.length) {
      const door = map.warps.reduce((a, b) => (b.y > a.y ? b : a))
      this.state.level = gymWaterStart(data, { width: map.width, height: map.height, ...this.base }, water.get(), water.start, [door.x, door.y - 1])
    }
    if (data.kind === 'hearthome') {
      // bonne porte tirée au sort ; son symbole est posé au hasard sur une des cases prévues, sans personnage
      this.state.level = Math.floor(Math.random() * data.doors.length)
      map.warps = gymDoors(data, this.state, (kept.gymWarps ??= map.warps))
      const free = data.clues.filter(([x, y]) => !taken(x, y))
      this.state.clue = free[Math.floor(Math.random() * free.length)]
    }
    this.paint = scene.add.graphics()
    this.paint.setDepth(0.005) // sous les pièces dessinées
    // les boules de neige se dessinent avec leur modèle : leur personnage reste là pour barrer la case
    if (data.art) this.view = new SinnohGymView(scene as unknown as ViewScene, data, this.state, map.width, (water) => this.raise(water), cast)
    this.apply()
  }

  // Verchamps : les personnages sont portés par l'eau et ses ponts, pendant qu'elle bouge aussi
  private raised = -1
  private raise(water: number): void {
    if (water === this.raised) return
    const at = gymHeights(this.data, water)
    if (!at) return
    this.raised = water
    this.map.lift = this.map.liftOver = at.map((h) => Math.round(h * GYM_LIFT))
  }

  /** Joliberges : pixels dont le joueur dépasse la vue pendant une montée (négatif en descente). */
  get rise(): number {
    return this.view?.drawn ? this.view.rise * GYM_LIFT : 0
  }

  // Joliberges : seuls les personnages de l'étage comptent ; pendant un trajet, ceux des étages traversés se voient aussi
  private people(low: number, high: number): void {
    if (this.data.kind !== 'canalave') return
    for (const [id, floor] of this.data.people) {
      const here = floor >= low && floor <= high
      if (!here && this.shown(id)) {
        this.hid.add(id)
        this.show(id, false)
      } else if (here && this.hid.delete(id)) this.show(id, true)
    }
  }

  private rideOf(k: number, from: number): GymRide | null {
    if (this.data.kind !== 'canalave') return null
    const { a, b } = this.data.platforms[k]
    const to = this.state.inB[k] ? b : a
    this.people(Math.min(from, to[2]), Math.max(from, to[2]))
    return { to: [to[0], to[1]], ms: rideMs(Math.max(Math.abs(a[0] - b[0]) * TILE, Math.abs(a[1] - b[1]) * TILE, Math.abs(a[2] - b[2]) * FLOOR_H), a[2] !== b[2]) }
  }

  private apply(ridden = -1): void {
    const { map, data, state, base } = this
    if (data.kind === 'pastoria') this.water?.set(state.level)
    const walls = gymWalls(data, state, map.width)
    if (walls) map.walls = walls
    if (!this.view?.drawn) this.raise(state.level * GYM_WATER)
    map.collision = base.collision.map((v, i) => {
      const g = gymBlocked(data, state, i % map.width, Math.floor(i / map.width))
      return g === undefined ? v : g ? 1 : 0
    })
    map.elevations = data.kind === 'canalave' ? undefined : gymElevations(data, state) ?? base.elevations
    if (ridden < 0) this.people(state.level, state.level) // sinon à la fin du trajet
    this.paint.clear()
    if (this.view?.drawn) this.view.change(state, ridden)
    else for (const m of gymMarks(data, state, map.width, map.height)) paintMark(this.paint, m)
  }

  private link: GymLink | null = null
  private pending: GymShared | null = null

  /** À plusieurs : l'état de la salle est celui que l'hôte retient. */
  join(link: GymLink, events: ViewScene['events']): void {
    const sync = getGymSync()
    const room = gymRoom(this.data)
    if (!sync || !room) return
    this.link = link
    const update = (): void => this.follow()
    events.on('update', update)
    events.once('shutdown', () => {
      events.off('update', update)
      sync.leave(room)
    })
    sync.enter(room, gymShare(this.data, this.state), (s) => (this.pending = s))
  }

  // ce qu'un autre a changé, appliqué quand mon personnage est à l'arrêt
  private follow(): void {
    const { pending, link, data } = this
    if (!pending || !link || !link.idle()) return
    this.pending = null
    const [x, y] = link.at()
    // la plateforme sous mes pieds s'en va : elle m'emmène
    let ride: [number, number] | null = null
    let plate = -1
    const from = this.state.level
    if (data.kind === 'canalave' && pending.inB) {
      const k = data.platforms.findIndex((p, i) => {
        const at = this.state.inB[i] ? p.b : p.a
        return pending.inB![i] !== this.state.inB[i] && at[0] === x && at[1] === y && at[2] === this.state.level
      })
      if (k >= 0) {
        const to = pending.inB[k] ? data.platforms[k].b : data.platforms[k].a
        this.state = { ...this.state, level: to[2] }
        ride = [to[0], to[1]]
        plate = k
      }
    }
    this.state = { ...this.state, ...pending }
    this.apply(plate)
    if (ride) this.riding = true
    const here = ride ?? [x, y]
    // Frimapic : des boules en moins n'enferment jamais (preuve des tests)
    const free = data.kind === 'snowpoint' || gymCanLeave(data, { width: this.map.width, height: this.map.height, ...this.base }, this.state, here, link.home, link.presses)
    if (!free) {
      if (data.kind === 'canalave') {
        this.state = { ...this.state, level: 0 }
        this.apply()
      }
      link.carry(link.home[0], link.home[1])
    } else if (ride) link.ride(this.rideOf(plate, from)!)
    link.settle()
  }

  private share(): void {
    getGymSync()?.act(gymShare(this.data, this.state))
  }

  /** Aiguille à sauter : deux cases d'un coup. */
  jumps(x: number, y: number, dir: string): boolean {
    return gymJump(this.data, this.state, x, y, dir)
  }

  /** Bouton A devant un sac de frappe. */
  push(x: number, y: number, dir: string): boolean {
    const hit = gymPush(this.data, this.state, x, y, dir)
    if (!hit) return false
    if (!hit.length) this.view?.nudge(x, y, dir)
    this.state = hit.state
    if (hit.length) {
      this.apply()
      this.share()
    }
    return hit.length > 0
  }

  /**
   * Arrivée sur une case de glace : sens de la suite de la glissade (null : arrêt), undefined hors de Frimapic.
   * Les boules de neige cassées sont retirées avant que la case soit éprouvée.
   */
  ice(x: number, y: number, dir: string, free: (x: number, y: number) => boolean, fresh: boolean): string | null | undefined {
    if (this.data.kind !== 'snowpoint') return undefined
    const data = this.data
    if (fresh) this.state.speed = 2 // on arrive en marchant : le pas donne l'élan
    const hit = gymIce(data, this.state, x, y, dir, (tx, ty, broken) => {
      for (const [id] of data.balls) if (broken.includes(id) && this.shown(id)) this.show(id, false)
      return free(tx, ty)
    })
    const broke = hit.broke !== null
    this.state = hit.state
    if (broke) {
      this.apply()
      this.share()
    }
    this.iceMs = gymIceMs(hit.state.speed, hit.dir !== null && hit.dir !== dir)
    return hit.dir
  }

  iceMs = 0 // durée de la prochaine case de glace

  /** Le joueur n'est plus sur la glace : l'élan est perdu. */
  halt(): void {
    this.state.speed = 0
  }

  /** Fin d'un pas : trajet de la plateforme qui emporte le joueur, ou null. */
  arrived(x: number, y: number): GymRide | null {
    if (this.riding) {
      this.riding = false
      this.view?.arrive()
      this.people(this.state.level, this.state.level)
      return null
    }
    const ride = gymStep(this.data, this.state, x, y)
    if (!ride) return null
    const from = this.state.level
    this.state = ride.state
    this.apply(ride.plate)
    this.share()
    this.riding = true
    return this.rideOf(ride.plate, from)
  }

  /** Verchamps : la console ne rend la main qu'une fois l'eau arrêtée. */
  settled(): Promise<void> {
    return this.data.kind === 'pastoria' && this.view ? this.view.still() : Promise.resolve()
  }

  /** Commande d'un script : 0 = bouton sous les pieds, 1 = l'horloge avance. */
  command(kind: number, arg: number, x: number, y: number): number {
    this.state = gymPress(this.data, this.state, x, y, arg)
    this.apply()
    this.share()
    return startElevation(elevationAt(this.map, x, y))
  }
}
