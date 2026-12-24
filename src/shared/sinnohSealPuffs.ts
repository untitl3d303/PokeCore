// Particules des sceaux quand une Ball s'ouvre : chacune part de la place de son sceau, après son délai.
import { parseSpa, type Spa } from './dsEffect/spa'
import { ParticleSystem } from './dsEffect/particles'
import { PIXEL } from './gen4Effect/world'

export interface SealPuff {
  spa: Uint8Array // archive de particules du sceau
  dx: number // place autour du point d'ouverture, en pixels de la console
  dy: number
  delay: number // images (30 par seconde) après l'ouverture
}

/** Au-delà, l'effet est coupé : il ne doit jamais retenir un combat. */
const LIMIT = 150

export class SealPuffs {
  systems: ParticleSystem[] = []
  private age = 0
  private waiting: { at: number; spa: Spa; x: number; y: number; seed: number }[] = []

  /** `spot` : point d'ouverture à l'écran. Un sceau illisible est simplement ignoré. */
  constructor(puffs: readonly SealPuff[], spot: { x: number; y: number }) {
    puffs.forEach((p, i) => {
      try {
        const spa = parseSpa(p.spa)
        if (spa.resources.length) this.waiting.push({ at: p.delay, spa, x: spot.x + p.dx, y: spot.y + p.dy, seed: i })
      } catch (e) {
        console.error('[sceaux] particules illisibles', e)
      }
    })
  }

  /** Aucun sceau lisible : la Ball s'ouvre alors comme d'habitude. */
  get empty(): boolean {
    return !this.waiting.length && !this.systems.length
  }

  get done(): boolean {
    return this.empty || this.age >= LIMIT
  }

  step(): void {
    if (this.done) return
    for (const w of this.waiting.filter((w) => w.at <= this.age)) {
      try {
        const sys = new ParticleSystem(w.spa, w.seed)
        const pos: [number, number, number] = [(w.x - 128) * PIXEL, (96 - w.y) * PIXEL, 0]
        sys.createEmitter(0, [0, 0, 0], (e) => (e.pos = [...pos])) // le jeu ne joue que la 1re ressource
        this.systems.push(sys)
      } catch (e) {
        console.error('[sceaux] particules illisibles', e)
      }
    }
    this.waiting = this.waiting.filter((w) => w.at > this.age)
    this.age++
    for (const s of this.systems) s.update()
    this.systems = this.systems.filter((s) => s.emitters.length)
    if (this.age >= LIMIT) this.systems = []
  }
}
