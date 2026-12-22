// Fond d'attaque et décor pendant une animation : fondus, défilement, secousse, gris (logique pure).
import type { G4Vm } from './vm'
import type { G4State } from './types'

const FADE = 12 // images d'un fondu de changement de fond (durée approchée)

export class BgLayer {
  id = -1
  alpha = 0
  x = 0
  y = 0
  gray = false
  tint: { color: number; amount: number } | null = null
  shake = { x: 0, y: 0 }
  scroll = { x: 0, y: 0 } // vitesse par image
  wave: G4State['wave'] = null
  private step: (() => boolean) | null = null
  private left = 0

  constructor(private readonly vm: G4Vm) {}

  get busy(): boolean {
    return this.step !== null
  }
  get half(): boolean {
    return this.step === null || this.left <= FADE
  }

  /** Change de fond : mode 0 fondu enchaîné, 1 passage par le noir ou le blanc, 2 drapeaux seuls. */
  switch(id: number, mode: number, flags: number, restore: boolean): void {
    const vars = this.vm.vars
    if (flags & 2 && !restore) {
      this.scroll = { x: this.scroll.x, y: this.scroll.y }
      this.x = vars[2]
      this.y = vars[3]
    }
    if (flags & 4 || restore) this.scroll = { x: 0, y: 0 }
    if (mode === 2) return
    const color = vars[4] === 1 ? 0x7fff : 0
    let t = 0
    const total = mode === 1 ? FADE * 2 : FADE
    this.left = total
    this.step = () => {
      t++
      this.left = total - t
      if (mode === 1) {
        this.tint = { color, amount: t <= FADE ? t / FADE : (total - t) / FADE }
        if (t === FADE) (this.id = restore ? -1 : id), (this.alpha = restore ? 0 : 1)
      } else {
        if (t === 1 && !restore) this.id = id
        this.alpha = restore ? 1 - t / FADE : t / FADE
      }
      if (t < total) return true
      if (mode === 1) this.tint = null
      if (restore) this.reset()
      return false
    }
  }

  set(id: number): void {
    this.id = id
    this.alpha = 1
  }

  /** Vitesse de défilement (variables 0 et 1 du changement de fond). */
  setVar(v: number, value: number): void {
    const s = (value << 16) >> 16
    if (v === 0) this.scroll.x = s
    else if (v === 1) this.scroll.y = s
  }

  update(): void {
    if (this.step && !this.step()) this.step = null
    if (this.id >= 0) (this.x += this.scroll.x), (this.y += this.scroll.y)
  }

  reset(): void {
    this.id = -1
    this.alpha = this.x = this.y = 0
    this.scroll = { x: 0, y: 0 }
    this.shake = { x: 0, y: 0 }
    this.tint = null
    this.gray = false
    this.wave = null
    this.step = null
  }

  state(): Pick<G4State, 'bg' | 'bgTint' | 'gray' | 'shake' | 'wave'> {
    const mirrored = (this.vm.attacker & 1) === 1
    return {
      bg: this.id >= 0 ? { id: this.id, x: this.x, y: this.y, alpha: this.alpha, mirrored } : null,
      bgTint: this.tint,
      gray: this.gray,
      shake: this.shake,
      wave: this.wave
    }
  }
}
