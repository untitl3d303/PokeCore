// Flèches dans les lieux à rails d'Unys, seulement quand la vue en 3D les dessine : la case voisine qui va dans le sens de
// la flèche (shared/ds3d/fieldRail), et ce qu'il faut pour montrer le héros tourné de ce côté. À plat : rien ne change.
import type { FieldRailLine } from '@shared/ds3d/fieldCamera'
import { railStep, type RailProbe } from '@shared/ds3d/fieldRail'
import type { Direction } from '@shared/maps'

const DIRS: readonly Direction[] = ['up', 'right', 'down', 'left']
const TILE = 16

export interface RailGround {
  lines: readonly FieldRailLine[]
  origin: readonly [number, number]
  height: (x: number, z: number, lift: number) => number
  look: ArrayLike<number> // regard de la caméra : x y z
}

export class RailKeys {
  /** Sens de la carte -> flèche qui l'a donné : le héros reste tourné comme la flèche à l'écran. -1 : inconnu. */
  readonly shown = [-1, -1, -1, -1]
  private key = -1
  private fromX = -1
  private fromY = -1
  private step = -1
  private before = -1

  reset(): void {
    this.shown.fill(-1)
    this.key = this.step = this.before = -1
    this.fromX = this.fromY = -1
  }

  turn(ground: RailGround, held: Direction | null, tx: number, ty: number, lift: number, probe: RailProbe): Direction | null {
    if (!held) {
      this.key = this.step = this.before = -1
      return null
    }
    const key = DIRS.indexOf(held)
    if (key !== this.key) {
      this.key = key
      this.step = this.before = -1
    } else if (tx !== this.fromX || ty !== this.fromY) this.before = this.step // on a bougé : ne pas revenir en arrière
    this.fromX = tx
    this.fromY = ty
    const x = ground.origin[0] + tx * TILE + TILE / 2
    const z = ground.origin[1] + ty * TILE + TILE / 2
    const d = railStep(ground.lines, x, ground.height(x, z, lift), z, key, probe, this.before, ground.look)
    this.step = d
    if (d < 0) return held
    this.shown.fill(-1)
    this.shown[d] = key
    return DIRS[d]
  }
}
