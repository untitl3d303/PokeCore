// Vie d'un monstre animé pendant le combat, image par image (60 par seconde), comme sur DS : boucle de repos,
// pauses au hasard entre deux boucles, clignements d'yeux, ralenti et teinte selon l'état. Logique pure.
import { puppetLength, type Puppet, type PuppetPose } from './mcss'

export interface PuppetMood {
  status?: string // identifiants Showdown : par, frz, slp, brn, psn, tox
  low: boolean // barre de PV jaune ou rouge
}

const SLOW = 0x555 / 4096 // endormi ou blessé : trois fois plus lent
const PAUSES = [48, 56, 64]
// Teinte de la palette (rouge, vert, bleu sur 31) ; gelé : fixe, les autres vont et viennent.
const TINT: Record<string, [number, number, number]> = { par: [15, 15, 0], frz: [15, 15, 31], psn: [15, 0, 15], tox: [15, 0, 15], brn: [15, 0, 0] }
const TINT_MAX = 12
const TINT_STEP = 25 // images entre deux niveaux

export class PuppetPlayer {
  private t = 0
  private rest = -1 // images restantes de la pause ; -1 = pas en pause
  private rested = 0
  private chance = 3 // une chance sur 3, puis 2, puis 1 de faire une pause en fin de boucle
  private blink = 0
  private speed = 1
  private level = 0
  private dir = 1
  private wait = 0
  private status: string | undefined
  private readonly loop: number

  constructor(private readonly puppet: Puppet, private readonly random: () => number = Math.random) {
    this.loop = puppetLength(puppet)
  }

  tick(mood: PuppetMood): void {
    if (mood.status !== this.status) {
      this.status = mood.status
      this.level = this.wait = 0
      this.dir = 1
    }
    if (mood.status === 'slp') this.speed = SLOW
    else if (!mood.status) this.speed = mood.low ? SLOW : 1
    if (mood.status && mood.status !== 'frz' && TINT[mood.status] && ++this.wait >= TINT_STEP) {
      this.wait = 0
      this.level += this.dir
      if (this.level === 0 || this.level === TINT_MAX) this.dir = -this.dir
    }
    if (mood.status === 'frz') return
    if (this.blink > 0) this.blink--
    else if (this.random() < 0.01) this.blink = 5
    if (this.rest >= 0) {
      this.rested += this.speed
      if (--this.rest < 0) this.t = this.rested = 0
      return
    }
    const before = Math.floor(this.t / this.loop)
    this.t += this.speed
    if (this.loop <= 0 || Math.floor(this.t / this.loop) === before) return
    // fin d'une boucle
    if (this.puppet.restart) this.t = 0
    else if (this.puppet.rest) {
      if (this.random() * this.chance-- >= 1) return
      this.chance = 3
      this.rest = PAUSES[Math.min(2, Math.floor(this.random() * 3))]
      this.rested = 0
      if (!this.puppet.rest.pose) this.t = Math.floor(this.t / this.loop) * this.loop
    }
  }

  get time(): number {
    return this.t
  }

  get pose(): PuppetPose {
    return { closed: this.status === 'slp' || this.blink > 0, ...(this.rest >= 0 ? { rest: this.rested } : {}) }
  }

  /** Teinte à poser sur le monstre : couleur 0-255 et force 0-1. */
  get tint(): { rgb: [number, number, number]; alpha: number } | null {
    const c = this.status ? TINT[this.status] : undefined
    const level = this.status === 'frz' ? 8 : this.level
    return c && level > 0 ? { rgb: c.map((v) => Math.round((v * 255) / 31)) as [number, number, number], alpha: level / 16 } : null
  }
}
