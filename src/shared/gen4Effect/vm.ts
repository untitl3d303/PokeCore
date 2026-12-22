// Machine qui joue un script d'animation de combat de Platine, image par image (30 par seconde, logique pure).
// Les tâches (déplacements, secousses, fondus...) sont dans func*.ts, le réglage des émetteurs dans emitters.ts.
import type { Spa } from '../dsEffect/spa'
import type { ParticleSystem, Emitter } from '../dsEffect/particles'
import { BgLayer } from './bgLayer'
import { exec } from './vmExec'
import { readCmd, wordsOf } from './script'
import type { Task } from './tasks'
import type { G4Bundle, G4Mon, G4Sound, G4Sprite, G4State } from './types'
import { battlerType, homeOf } from './world'

const MAX_FRAMES = 900 // 30 s : garde contre un script qui n'en finirait pas
const newMon = (): G4Mon => ({ x: 0, y: 0, sx: 1, sy: 1, rot: 0, alpha: 1, hidden: false, tint: null })

export interface G4Particles {
  sys: ParticleSystem
  flip: boolean
  projection: number
  slots: Map<number, Emitter> // émetteurs nommés par le script
}

export class G4Vm {
  frame = 0
  done = false
  vars: number[] = new Array(10).fill(0)
  readonly mons: G4Mon[] = [newMon(), newMon(), newMon(), newMon()]
  readonly sprites = new Map<number, G4Sprite & { manager: number; auto: boolean }>()
  readonly systems = new Map<number, G4Particles>()
  readonly sounds: G4Sound[] = []
  readonly bg: BgLayer
  /** Commandes ou fonctions pas faites (« f12 », « c68 ») et faites de façon approchée (« a12 », « s3 »). */
  readonly missing = new Set<string>()
  readonly rough = new Set<string>()
  tasks: Task[] = []
  readonly ghosts: G4State['ghosts'] = []
  overlay: G4State['overlay'] = null
  words: Int32Array
  at = 0
  wait = 0
  hold: (() => boolean) | null = null
  stack: { words: Int32Array; at: number }[] = []
  loops: { left: number; at: number }[] = []
  readonly spas = new Map<number, Spa>()
  spriteId = 100
  lastSystem = 0
  private ending = false
  private over = false

  constructor(readonly bundle: G4Bundle) {
    const b = bundle.scripts[this.key(bundle.request.common ?? false, bundle.request.move)]
    if (!b) throw new Error('animation absente')
    this.words = wordsOf(b)
    this.bg = new BgLayer(this)
  }

  private key(common: boolean, n: number): string {
    return (common ? 's' : 'm') + n
  }

  get attacker(): number {
    return this.bundle.request.attacker
  }
  get defender(): number {
    return this.bundle.request.defender
  }
  get doubles(): boolean {
    return this.bundle.request.doubles
  }
  type(b: number): number {
    return battlerType(b, this.doubles)
  }
  /** +1 pour un camp du joueur, -1 pour un adversaire. */
  dir(b: number): number {
    return b & 1 ? -1 : 1
  }
  exists(b: number): boolean {
    return this.doubles ? b >= 0 && b < 4 : b === this.attacker || b === this.defender || b < 2
  }
  /** Position actuelle du centre d'un monstre à l'écran. */
  monAt(b: number): { x: number; y: number } {
    const [x, y] = homeOf(b, this.doubles)
    return { x: x + this.mons[b].x, y: y + this.mons[b].y }
  }
  moveMon(b: number, x: number, y: number): void {
    const [hx, hy] = homeOf(b, this.doubles)
    this.mons[b].x = x - hx
    this.mons[b].y = y - hy
  }

  /** Camps désignés par un masque du script. */
  battlers(mask: number): number[] {
    const a = this.attacker
    const d = this.defender
    const all = this.doubles ? [0, 1, 2, 3] : [0, 1]
    if (mask & 64) return all
    if (mask & 32) return all.filter((b) => b !== a)
    const out: number[] = []
    const add = (b: number): void => {
      if (all.includes(b) && !out.includes(b)) out.push(b)
    }
    const fixed = (mask & 2048) !== 0
    if (mask & 2) add(fixed ? 0 : a)
    if (mask & 4) this.doubles && add(fixed ? 2 : a ^ 2)
    if (mask & 8) add(fixed ? 1 : d)
    if (mask & 16) this.doubles && add(fixed ? 3 : d ^ 2)
    return out
  }

  /** Lance une tâche et lui fait faire sa première image tout de suite, comme le jeu. */
  start(t: Task): void {
    if (t()) this.tasks.push(t)
  }

  step(): void {
    if (this.done) return
    this.frame++
    this.ghosts.length = 0
    this.overlay = null
    this.tasks = this.tasks.filter((t) => t())
    this.bg.update()
    this.run()
    for (const s of this.sprites.values()) this.animate(s)
    for (const p of this.systems.values()) p.sys.update()
    if (this.over || this.frame >= MAX_FRAMES) this.finish()
  }

  private animate(s: G4Sprite & { auto: boolean }): void {
    const anim = this.bundle.sheets[s.sheet]?.anims[s.anim]
    if (!anim?.frames.length || !s.auto) return
    if (++s.time < anim.frames[s.frame % anim.frames.length].time) return
    s.time = 0
    s.frame = s.frame + 1 < anim.frames.length ? s.frame + 1 : anim.loop ? 0 : s.frame
  }

  private finish(): void {
    this.done = true
    this.tasks = []
    this.ghosts.length = 0
    this.overlay = null
    this.sprites.clear()
    this.systems.clear()
    this.bg.reset()
    this.mons.forEach((m, i) => (this.mons[i] = Object.assign(m, newMon())))
  }

  get particlesBusy(): boolean {
    return [...this.systems.values()].some((p) => p.sys.emitters.length > 0)
  }

  private run(): void {
    if (this.over) return
    if (this.wait > 0) {
      this.wait--
      return
    }
    if (this.hold) {
      if (!this.hold()) return
      this.hold = null
    }
    for (let guard = 0; guard < 2000; guard++) {
      if (this.at >= this.words.length) return void this.end()
      const c = readCmd(this.words, this.at)
      this.at = c.next
      if (exec(this, c)) return
    }
    this.missing.add('boucle')
    this.over = true
  }

  /** Attend que la condition soit vraie avant la commande suivante. */
  until(f: () => boolean): boolean {
    if (f()) return false
    this.hold = f
    return true
  }

  end(): boolean {
    if (!this.ending) {
      this.ending = true
      const later = (): boolean => !this.particlesBusy && !this.tasks.length && this.sounds.every((s) => s.at <= this.frame)
      this.hold = () => {
        if (!later()) return false
        this.over = true
        return false
      }
    }
    return true
  }

  /** Copie d'une image 2D (gérée et libérée comme l'originale). */
  addCopy(s: G4Sprite & { manager: number; auto: boolean }): void {
    this.sprites.set(this.spriteId++, s)
  }

  /** Émetteur n du dernier système de particules utilisé. */
  emitterAt(index: number, slot = this.lastSystem): Emitter | undefined {
    return this.systems.get(slot)?.slots.get(index)
  }
  dropEmitter(e: Emitter): void {
    for (const p of this.systems.values()) p.sys.deleteEmitter(e)
  }

  /** Ce qu'il faut dessiner à cette image. */
  state(): G4State {
    return {
      frame: this.frame,
      mons: this.mons,
      ghosts: this.ghosts,
      overlay: this.overlay,
      sprites: [...this.sprites.values()].filter((s) => s.visible),
      particles: [...this.systems.values()].map((p) => ({ sys: p.sys, flip: p.flip })),
      ...this.bg.state(),
      sounds: this.sounds
    }
  }
}
