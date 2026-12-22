// Arène de Sinnoh dans la scène de carte : l'état du mécanisme réécrit la collision (et la hauteur à Verchamps),
// puis se dessine par-dessus le décor. L'état repart de zéro à chaque entrée, comme sur DS.
import { elevationAt, startElevation } from '@shared/elevation'
import { gymBlocked, gymDoors, gymElevations, gymInit, gymJump, gymMarks, gymMat, gymPress, gymPush, gymStep, type Cell, type GymData, type GymState, type Mark } from '@shared/sinnohGym'

const TILE = 16

export interface SinnohGymMap {
  width: number
  height: number
  collision: number[]
  elevations?: number[]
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
  // dalle claire sous le symbole de la bonne porte
  if (m.kind === 'indice') box(0xf8f8f8, 0.95, 0x806020, -6)
  else if (m.kind === 'mur') box(0x404858, 0.85, 0x101018)
  else if (m.kind === 'sol') box(0xf8f8f8, 0.3, 0xffffff, 0)
  else if (m.kind === 'eau') box(0x3890f0, 0.45, 0x2060c0, 0)
  else if (m.kind === 'plateforme') box(0xf0d060, 0.6, 0x806020)
  else if (m.kind === 'sac') disc(0xc03830, 6, 0x601810)
  else {
    disc(0x303030, 7, 0x000000)
    disc(0x909090, 3, 0x000000)
  }
}

export class SinnohGym {
  private state: GymState
  private base: { collision: number[]; elevations?: number[] }
  private paint: Paint
  private hid = new Set<number>()
  private riding = false
  private clue: Mark | null = null

  constructor(private scene: GymScene, private map: SinnohGymMap, private data: GymData, private show: (localId: number, visible: boolean) => void, private shown: (localId: number) => boolean, saved: number, entryY: number, stamp: (src: [number, number, number], x: number, y: number) => void) {
    // les murs d'origine sont gardés à part : le tableau reçu (carte en cache) n'est jamais modifié
    const kept = map as SinnohGymMap & { gymBase?: { collision: number[]; elevations?: number[] } }
    this.base = kept.gymBase ??= { collision: map.collision, elevations: map.elevations }
    this.state = gymInit(data, saved, entryY)
    if (data.kind === 'hearthome') this.openDoor(data.doors)
    this.paint = scene.add.graphics()
    this.paint.setDepth(0.01)
    this.apply()
    // l'indice : le tapis de la bonne porte, recopié au centre de la dalle
    if (this.clue && data.kind === 'hearthome') stamp(gymMat(data.doors[this.state.level]), this.clue.x * TILE + 8, this.clue.y * TILE + 8)
  }

  // bonne porte tirée au sort ; une case libre au hasard montre son symbole
  private openDoor(doors: Cell[]): void {
    const { map } = this
    this.state.level = Math.floor(Math.random() * doors.length)
    map.warps = gymDoors(this.data, this.state, map.warps)
    const free = map.collision.flatMap((v, i) => (v === 0 && Math.floor(i / map.width) > 3 && !map.warps.some((w) => w.y * map.width + w.x === i) ? [i] : []))
    const at = free[Math.floor(Math.random() * free.length)]
    if (at !== undefined) this.clue = { x: at % map.width, y: Math.floor(at / map.width), w: 1, h: 1, kind: 'indice' }
  }

  private apply(): void {
    const { map, data, state, base } = this
    map.collision = base.collision.map((v, i) => {
      const g = gymBlocked(data, state, i % map.width, Math.floor(i / map.width))
      return g === undefined ? v : g ? 1 : 0
    })
    map.elevations = data.kind === 'canalave' ? undefined : gymElevations(data, state) ?? base.elevations
    if (data.kind === 'canalave')
      for (const [id, floor] of data.people) {
        if (floor !== state.level && this.shown(id)) {
          this.hid.add(id)
          this.show(id, false)
        } else if (floor === state.level && this.hid.delete(id)) this.show(id, true)
      }
    this.paint.clear()
    for (const m of gymMarks(data, state, map.width, map.height)) paintMark(this.paint, m)
    if (this.clue) paintMark(this.paint, this.clue)
  }

  /** Aiguille à sauter : deux cases d'un coup. */
  jumps(x: number, y: number, dir: string): boolean {
    return gymJump(this.data, this.state, x, y, dir)
  }

  /** Bouton A devant un sac de frappe. */
  push(x: number, y: number, dir: string): boolean {
    const hit = gymPush(this.data, this.state, x, y, dir)
    if (!hit) return false
    this.state = hit.state
    if (hit.length) this.apply()
    return hit.length > 0
  }

  /** Fin d'un pas : case où la plateforme emporte le joueur, ou null. */
  arrived(x: number, y: number): Cell | null {
    if (this.riding) {
      this.riding = false
      return null
    }
    const ride = gymStep(this.data, this.state, x, y)
    if (!ride) return null
    this.state = ride.state
    this.apply()
    if (ride.to[0] === x && ride.to[1] === y) return null
    this.riding = true
    return ride.to
  }

  /** Commande d'un script : 0 = bouton sous les pieds, 1 = l'horloge avance. */
  command(kind: number, arg: number, x: number, y: number): number {
    this.state = gymPress(this.data, this.state, x, y, arg)
    this.apply()
    return startElevation(elevationAt(this.map, x, y))
  }
}
