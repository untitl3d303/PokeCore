// Colonnes Lances (Platine) : la Chaîne Rouge d'Hélio, image par image (30 par seconde). Le modèle de la chaîne joue son
// animation une fois pendant que le calque 2D (lueur plein écran) bat douze fois, de plus en plus fort, puis s'éteint.
// Poids du mélange de la console, sur 16 : `glow` = calque ajouté, `field` = ce qui reste du décor dessous.
// Supposé (lu dans la décompilation) : rythme et poids.

const PULSES = 12
const GAP = 8 // images au moins entre deux battements
const MAX = 600 // jamais plus long (animation illisible)

export class SpearChain {
  glow = 0
  field = 31
  frame = -1 // image du modèle ; -1 : caché
  private ticks = 0
  private pulse = 0
  private wait = 0
  private ending = false

  constructor(private length: number) {}

  /** Une image ; faux quand l'effet est fini. */
  tick(): boolean {
    if (++this.ticks > MAX) return false
    this.frame = this.ticks <= this.length ? this.ticks - 1 : -1
    if (this.ending) return !this.toward(0, 0)
    let reached = this.pulse === PULSES
    if (!reached && ++this.wait >= GAP) {
      reached = this.beat(this.pulse)
      if (reached) [this.wait, this.pulse] = [0, this.pulse + 1]
    }
    if (reached && this.ticks >= this.length) this.ending = true
    return true
  }

  private beat(n: number): boolean {
    if (n === 0) return this.toward(this.glow, 16)
    if (n % 2) return this.toward(8, 8)
    const low = n <= 4 ? 2 : n <= 8 ? 3 : n <= 10 ? 4 : 5
    return this.toward(low, 16 - low)
  }

  // un cran par image vers le but ; vrai si les deux y étaient déjà
  private toward(glow: number, field: number): boolean {
    const there = this.glow === glow && this.field === field
    this.glow += Math.sign(glow - this.glow)
    this.field += Math.sign(field - this.field)
    return there
  }
}
