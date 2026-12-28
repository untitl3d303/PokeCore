// Colonnes Lances (Platine) : le vol des trois gardiens des lacs jusqu'au portail, image par image (30 par seconde),
// sans rien dessiner. Places en pixels de la console (16 par case, dans la matrice de la zone).
// Supposé (lu dans la décompilation, pas vérifié sur la ROM) : places, durées, sinus, éclair, ordre et cris.

export interface SpearFxImg { png: string; ax: number; ay: number } // image et place de l'origine du modèle dedans
export type SpearFxData =
  | { fx: 'chain'; frames: SpearFxImg[]; glow: string | null } // glow : calque 2D plein écran (256 x 192)
  | { fx: 'flight'; guardians: SpearFxImg[][] } // Créhelf, Créfadet, Créfollet

export type SpearWay = 'up' | 'down' | 'left' | 'right'
export type SpearFlightEvent =
  | { kind: 'se'; id: number }
  | { kind: 'cry'; id: number }
  | { kind: 'face'; who: 'cynthia' | 'player'; way: SpearWay }

export const FLIGHT_HEIGHT = 99 // hauteur de vol au-dessus du zéro de la carte
const ARRIVAL_SE = 1750 // CLIMAX10
const CRY = [480, 482, 481]
const START_X = [504, 504, 435]
const START_Z = 320
const FLASH_AFTER = [68, 38, 390] // images de vol avant que l'écran blanchisse

type Frames = Generator<undefined, void, undefined>
interface Wave { axis: 'x' | 'z'; step: number; amp: number; lead?: number } // écart cumulé : cos(angle) * amp

export class SpearFlight {
  x = 0
  z = 0
  guardian = 0 // 0 à 2 ; 3 : tous partis
  visible = false // le modèle vole
  person = false // Créfollet montré comme personnage
  white = 0 // 0 à 16
  anim = 0
  private events: SpearFlightEvent[] = []
  private turn = 0 // compte des têtes qui se tournent ; 0 : pas commencé
  private readonly main = this.play()

  /** Une image ; faux quand la scène est finie. */
  tick(): boolean {
    this.anim++
    return !this.main.next().done
  }

  take(): SpearFlightEvent[] {
    return this.events.splice(0)
  }

  private cry(k: number): void {
    this.events.push({ kind: 'cry', id: CRY[k] })
  }

  private face(cynthia: SpearWay, player: SpearWay): void {
    this.events.push({ kind: 'face', who: 'cynthia', way: cynthia }, { kind: 'face', who: 'player', way: player })
  }

  private heads(): void {
    if (!this.turn) return
    if (this.turn === 20) this.face('down', 'down')
    if (this.turn === 40) this.face('left', 'right')
    if (this.turn === 50) this.face('up', 'up')
    this.turn++
  }

  // Une image de mise en place puis les images t = first..n d'un trajet droit, avec un écart ondulé au besoin.
  private *glide(to: [number, number | null], n: number, first = 0, wave?: Wave, each?: (t: number) => void): Frames {
    const [x0, z0] = [this.x, this.z]
    const [x1, z1] = [to[0], to[1] ?? z0]
    let off = 0
    yield
    for (let t = first; t <= n; t++) {
      if (wave) off += Math.cos(((t + (wave.lead ?? 0)) * wave.step * Math.PI) / 180) * wave.amp
      this.x = x0 + ((x1 - x0) * t) / n + (wave?.axis === 'x' ? off : 0)
      this.z = z0 + ((z1 - z0) * t) / n + (wave?.axis === 'z' ? off : 0)
      each?.(t)
      yield
    }
  }

  // écart ondulé sur place (x fixe), autour de la profondeur atteinte
  private *sway(frames: number, step: number, amp: number, each?: () => void): Frames {
    for (let t = 0; t < frames; t++) {
      this.z += Math.cos((t * step * Math.PI) / 180) * amp
      each?.()
      if (t < frames - 1) yield
    }
  }

  private *uxie(): Frames {
    yield* this.glide([573, 360], 20, 1)
    this.cry(0)
    // la profondeur repart de 360 à chaque boucle
    this.z = 360
    yield* this.glide([444, null], 20, 0, { axis: 'z', step: 9, amp: 3 })
    this.z = 360
    yield* this.glide([507, null], 20, 0, { axis: 'z', step: 4, amp: -3 })
    yield
  }

  private *azelf(): Frames {
    yield* this.glide([606, 370], 8, 1)
    yield* this.glide([438, 442], 8, 1)
    this.cry(1)
    yield* this.glide([504, 337], 8, 1)
    for (let t = 0; t < 8; t++) yield
    yield
  }

  private *mesprit(): Frames {
    const heads = (): void => this.heads()
    yield* this.glide([555, 347], 32)
    yield* this.glide([507, 347], 32, 0, { axis: 'z', step: 5, amp: 3 })
    yield* this.sway(64, 11, -2)
    yield
    yield* this.glide([465, 498], 32, 0, { axis: 'x', step: 5, amp: -4, lead: 2 })
    this.face('left', 'left')
    yield* this.sway(32, 11, 1)
    this.turn = 1
    this.heads()
    yield
    yield* this.glide([503, 505], 32, 0, { axis: 'z', step: 5, amp: 2 }, heads)
    this.heads()
    yield* this.glide([503, 484], 8, 0, undefined, (t) => {
      if (t >= 3 && this.white < 16) this.white += 2
      this.heads()
    })
    const pause = (): undefined => void this.heads()
    while (this.white < 16) { this.white += 2; yield pause() }
    this.person = true
    this.visible = false
    yield pause()
    while (this.white > 0) { this.white -= 1; yield pause() }
    this.cry(2)
    yield pause()
    for (let t = 0; t < 60; t++) yield pause()
    while (this.white < 16) { this.white += 2; yield pause() }
    this.person = false
    this.visible = true
    yield pause()
    this.heads()
    const x = this.x
    yield* this.glide([x, 349], 32, 0, { axis: 'x', step: 5, amp: 8, lead: 2 }, () => {
      if (this.white > 0) this.white -= 1
      this.heads()
    })
    this.heads()
    yield* this.glide([504, 330], 20, 0, undefined, heads)
  }

  private *route(k: number): Frames {
    yield* k === 0 ? this.uxie() : k === 1 ? this.azelf() : this.mesprit()
    yield* this.glide([504, 439], 6) // tous finissent dans le portail
  }

  private *play(): Frames {
    for (this.guardian = 0; this.guardian < 3; this.guardian++) {
      const k = this.guardian
      for (let t = 0; t < 30; t++) yield
      while (this.white > 0) { this.white -= 1; yield }
      this.anim = 0
      ;[this.x, this.z] = [START_X[k], START_Z]
      this.visible = true
      yield
      const fly = this.route(k)
      let flown = 0
      while (!fly.next().done) {
        flown++
        if (flown > FLASH_AFTER[k]) {
          if (this.white < 16) this.white = Math.min(16, this.white + 2)
          else flown = 0
        }
        yield
      }
      this.events.push({ kind: 'se', id: ARRIVAL_SE })
      while (this.white < 16) { this.white = Math.min(16, this.white + 2); yield }
      this.visible = false
      yield
    }
    for (let t = 0; t < 30; t++) yield
    while (this.white > 0) { this.white -= 1; yield }
  }
}
