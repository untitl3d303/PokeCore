// Animation d'une Ball de Platine, image par image (30 par seconde) : envoi d'un monstre, ou capture.
// Places, courbe du lancer, chute, secousses et bruitages sont ceux du jeu ; les pauses entre deux temps sont approchées.
import { parseSpa } from '../dsEffect/spa'
import { ParticleSystem } from '../dsEffect/particles'
import { SealPuffs, type SealPuff } from '../sinnohSealPuffs'
import type { PlacedSeal } from '../sinnohSeals'
import { parabola, type Task } from './tasks'
import type { G4Sheet, G4Sound } from './types'
import { PIXEL, toScreen, worldPos } from './world'

export interface G4BallMotion {
  fall: { dy: number; cell: number }[]
  shakes: number[][] // une ligne de pas horizontaux par secousse
}

export interface G4BallSounds {
  throw: number; open: number; bounce1: number; bounce2: number; bounce3: number; bounce4: number
  shake: number; caught: number; escape: number
}

export interface G4BallData {
  sheet: G4Sheet
  burst: Uint8Array // particules à l'ouverture (envoi)
  effect: Uint8Array // particules de capture
  recall: Uint8Array // particules du rappel
  color: number // couleur BGR555 que prend la créature en sortant ou en rentrant
  motion: G4BallMotion
  sounds: G4BallSounds
  puffs?: SealPuff[] // sceaux de la capsule : à la place des particules de la Ball
}

/** Créature concernée : camp, et en double sa place (1 : celle du partenaire ou du second adversaire). */
interface G4BallTarget {
  doubles?: boolean
  slot?: 0 | 1
}

/** Dresseur vu de dos qui lance : sa place au départ, et la durée de ses trois premières poses (en images de sprite). */
export interface G4Thrower {
  x: number
  y: number
  poses: number[]
}
/** Il quitte l'écran pendant son geste : pixels par tour. */
export const G4_THROW_STEP = 5
// place de la Ball dans sa main à chacune des poses (code du combat) ; à la quatrième, elle part
const HAND = [[0, 128], [-34, 4], [-28, -11], [50, -12]]

export type G4BallRequest = G4BallTarget &
  (
    | { kind: 'send'; side: 0 | 1; seals?: PlacedSeal[]; thrower?: G4Thrower } // 0 : le joueur ou son partenaire lance, 1 : la Ball de l'adversaire s'ouvre sur place
    | { kind: 'recall'; side: 0 | 1 } // la créature rentre : teinte, rétrécissement vers ses pieds
    | { kind: 'capture'; shakes: 0 | 1 | 2 | 3; caught: boolean } // vise l'adversaire
  )

/** Numéro de la créature visée (0 joueur, 1 adversaire, 2 partenaire, 3 second adversaire). */
export const ballBattler = (req: G4BallRequest): number => (req.kind === 'capture' ? 1 : req.side) + (req.doubles && req.slot ? 2 : 0)

export interface G4BallState {
  frame: number
  ball: { x: number; y: number; rot: number; cell: number; visible: boolean; dark: number }
  mon: { scale: number; white: number; hidden: boolean; feet?: boolean } // le monstre envoyé, rappelé ou visé ; feet : rétrécit vers le bas
  particles: { sys: ParticleSystem; flip: boolean }[]
  sounds: G4Sound[]
}

// Places de la console (centre des créatures) par type de place : seul (joueur, adversaire), puis les quatre du double.
// La Ball se pose sous ce point ; les particules s'ouvrent à la place « de particules », décalée comme le jeu le fait.
const HOME = [[64, 112], [192, 48], [40, 112], [216, 50], [80, 120], [176, 42]]
const LAND = [[64, 144], [192, 86], [40, 152], [216, 88], [80, 160], [176, 80]]
const BURST_SHIFT = [[10, 16], [-5, 7], [2, 20], [-4, 7], [2, 20], [-6, 3]]
/** Images où un rebond se fait entendre pendant la chute. */
const BOUNCE_AT = [1, 8, 14, 18, 20]

export class G4Ball {
  frame = 0
  done = false
  readonly ball = { x: 0, y: 0, rot: 0, cell: 0, visible: true, dark: 0 }
  private readonly spot: { x: number; y: number }
  private readonly type: number
  readonly mon: G4BallState['mon'] = { scale: 1, white: 0, hidden: false }
  private readonly sounds: G4Sound[] = []
  private systems: ParticleSystem[] = []
  private steps: (() => Task)[] = []
  private task: Task | null = null
  private seals: SealPuffs | null = null

  /** `positions` : table des places de la console (loadGen4Anims(rom).positions). */
  constructor(private readonly data: G4BallData, req: G4BallRequest, positions: Int32Array) {
    this.type = req.doubles ? 2 + ballBattler(req) : ballBattler(req)
    const [x, y] = worldPos(positions, this.type, 0)
    const p = toScreen(x, y)
    this.spot = { x: p.x - BURST_SHIFT[this.type][0], y: p.y + BURST_SHIFT[this.type][1] }
    if (req.kind === 'send') this.send(req.side, req.thrower)
    else if (req.kind === 'recall') this.recall()
    else this.capture(req.shakes, req.caught)
  }

  step(): void {
    if (this.done) return
    this.frame++
    while (!this.task && this.steps.length) this.task = this.steps.shift()!()
    if (this.task && !this.task()) this.task = null
    for (const s of this.systems) s.update()
    this.systems = this.systems.filter((s) => s.emitters.length)
    this.seals?.step()
    if ((!this.task && !this.steps.length && !this.systems.length && (!this.seals || this.seals.done)) || this.frame >= 600) this.done = true
  }

  state(): G4BallState {
    return { frame: this.frame, ball: this.ball, mon: this.mon, particles: [...this.systems, ...(this.seals?.systems ?? [])].map((sys) => ({ sys, flip: false })), sounds: this.sounds }
  }

  private sound(id: number): void {
    this.sounds.push({ at: this.frame, id, pan: 0 })
  }

  private burst(bytes: Uint8Array, x: number, y: number): void {
    const spa = parseSpa(bytes)
    const sys = new ParticleSystem(spa, 0)
    const pos: [number, number, number] = [(x - 128) * PIXEL, (96 - y) * PIXEL, 0]
    spa.resources.forEach((_, i) => sys.createEmitter(i, [0, 0, 0], (e) => (e.pos = [...pos])))
    this.systems.push(sys)
  }

  /** `n` images pendant lesquelles `f` reçoit l'avancement de 0 à 1. */
  private span(n: number, f: (k: number) => void, start?: () => void): void {
    this.steps.push(() => {
      start?.()
      let t = 0
      return () => (f(++t / n), t < n)
    })
  }

  /** Séquence d'images de la Ball, à partir de sa séquence n. */
  private playing(anim: number, t: number): number {
    const a = this.data.sheet.anims[anim]
    if (!a?.frames.length) return 0
    const total = a.frames.reduce((n, f) => n + f.time, 0)
    let at = a.loop ? t % total : Math.min(t, total - 1)
    for (const f of a.frames) if ((at -= f.time) < 0) return f.cell
    return 0
  }

  private fly(from: { x: number; y: number }, to: { x: number; y: number }, frames: number, height: number): void {
    this.steps.push(() => {
      const next = parabola(from.x, to.x, from.y, to.y, frames, height)
      let t = 0
      this.sound(this.data.sounds.throw)
      return () => {
        const p = next()
        if (!p) return false
        this.ball.x = p.x
        this.ball.y = p.y
        this.ball.rot += (0x2000 * 360) / 0x10000
        this.ball.cell = this.playing(0, ++t)
        return true
      }
    })
  }

  private open(particles: Uint8Array | null, mon: (k: number) => void, at: () => { x: number; y: number }, start?: () => void): void {
    this.span(20, (k) => {
      this.ball.cell = this.playing(1, Math.round(k * 20))
      mon(k)
    }, () => {
      this.ball.rot = 0
      this.sound(this.data.sounds.open)
      const p = at()
      if (particles) this.burst(particles, p.x, p.y)
      start?.()
    })
  }

  // la Ball suit la main pendant le geste ; rend le point d'où elle part
  private hold(by: G4Thrower): { x: number; y: number } {
    const last = by.poses.reduce((n, t) => n + t, 0) / 2 // deux images de sprite par tour
    const put = (t: number): void => {
      let pose = 0
      for (let at = t * 2; pose < by.poses.length && at >= by.poses[pose]; pose++) at -= by.poses[pose]
      this.ball.x = by.x - G4_THROW_STEP * t + HAND[pose][0]
      this.ball.y = by.y + HAND[pose][1]
    }
    put(last)
    const out = { x: this.ball.x, y: this.ball.y }
    put(0)
    let t = 0
    this.span(Math.round(last), () => put(t++))
    return out
  }

  private send(side: 0 | 1, thrower?: G4Thrower): void {
    const land = { x: LAND[this.type][0], y: LAND[this.type][1] }
    this.mon.hidden = true
    this.ball.x = side ? land.x : 10
    this.ball.y = side ? land.y : 100
    if (side) this.span(12, () => undefined)
    else this.fly(thrower ? this.hold(thrower) : { x: 10, y: 100 }, land, 20, 48)
    const seals = this.data.puffs?.length ? new SealPuffs(this.data.puffs, this.spot) : null
    this.open(seals && !seals.empty ? null : this.data.burst, (k) => {
      this.mon.hidden = false
      this.mon.scale = k
      this.mon.white = 1 - k
    }, () => this.spot, () => (this.seals = seals && !seals.empty ? seals : null))
    this.span(1, () => {
      this.ball.visible = false
    })
  }

  /** Rappel : la Ball s'ouvre aux pieds de la créature, qui prend sa couleur puis rétrécit. */
  private recall(): void {
    const at = { x: LAND[this.type][0], y: LAND[this.type][1] }
    this.mon.feet = true
    this.ball.x = at.x
    this.ball.y = at.y
    let t = 0
    this.span(25, () => {
      // Ball : fermée, entrouverte à la 4e image, puis elle se referme.
      this.ball.cell = this.frameCell(1, t < 4 ? 0 : t < 10 ? 2 : t < 16 ? 1 : 0)
      this.mon.white = Math.min(1, t / 16)
      this.mon.scale = 1 - Math.max(0, t - 16) / 8
      if (t === 4) {
        this.sound(this.data.sounds.open)
        this.burst(this.data.recall, at.x - 1, at.y - 4)
      }
      t++
    })
    this.span(1, () => {
      this.mon.hidden = true
      this.ball.visible = false
    })
  }

  private frameCell(anim: number, frame: number): number {
    return this.data.sheet.anims[anim]?.frames[frame]?.cell ?? 0
  }

  /** La Ball tombe et rebondit : pas verticaux et poses lus dans la ROM. */
  private bounce(): void {
    const { fall } = this.data.motion
    const sounds = [this.data.sounds.bounce1, this.data.sounds.bounce1, this.data.sounds.bounce2, this.data.sounds.bounce3, this.data.sounds.bounce4]
    let t = 0
    this.span(fall.length, () => {
      const step = fall[t++]
      if (!step) return
      this.ball.y += step.dy
      this.ball.cell = step.cell
      const n = BOUNCE_AT.indexOf(t)
      if (n >= 0) this.sound(sounds[n])
    }, () => (this.ball.cell = 0))
  }

  private capture(shakes: number, caught: boolean): void {
    const up = { x: HOME[this.type][0], y: HOME[this.type][1] + 8 }
    const ground = LAND[this.type][1]
    this.ball.x = -30
    this.ball.y = 160
    this.fly({ x: -30, y: 160 }, up, 16, 64)
    this.open(this.data.effect, (k) => {
      this.mon.scale = 1 - k
      this.mon.white = k
    }, () => up)
    this.span(15, () => undefined, () => {
      this.mon.hidden = true
      this.ball.cell = 0
    })
    this.span(8, (k) => (this.ball.y = up.y + (ground - up.y) * k * k))
    this.bounce()
    for (let i = 0; i < Math.min(3, shakes); i++) {
      const row = this.data.motion.shakes[i]
      let t = 0
      this.span(20, () => undefined)
      this.span(row.length, () => {
        const v = row[t++] ?? 0
        this.ball.x += v
        this.ball.rot += v * 2
        if (t === 5) this.sound(this.data.sounds.shake)
        if (t === row.length) this.ball.rot = 0
      })
    }
    this.span(20, () => undefined)
    if (caught) {
      this.span(16, (k) => (this.ball.dark = 0.5 * Math.min(1, k * 2)), () => {
        this.sound(this.data.sounds.caught)
        this.burst(this.data.effect, up.x, ground)
      })
    } else {
      this.open(this.data.burst, (k) => {
        this.mon.hidden = false
        this.mon.scale = k
        this.mon.white = 1 - k
      }, () => this.spot)
      this.span(1, () => (this.ball.visible = false), () => this.sound(this.data.sounds.escape))
    }
  }
}
