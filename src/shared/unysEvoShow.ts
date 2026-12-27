// Scène d'évolution de Blanc 2 (60 images par seconde) : fond et particules de la ROM, le {#Mon} blanchit, se défait
// en morceaux qui tournent en hélice et prennent la nouvelle forme, puis éclair et révélation. Logique pure.
import type { EvoCue } from './dsEvolution'
import { ParticleSystem } from './dsEffect/particles'
import { parseSpa } from './dsEffect/spa'
import type { Img } from './dsImg'
import type { UnysKit } from './unysMenus'
import { ROWS, UnysPieces, WIDTH, type Piece } from './unysEvoPieces'
import { base, mon, sparks, square, talk, TAN, veil, type Stage } from './unysGrowDraw'

/** Image de départ de chaque émetteur, depuis le début de la transformation. */
const EVENTS: [number, number][] = [[0, 1], [0, 0], [0, 2], [0, 3], [0, 4], [500, 5], [500, 6], [755, 7], [783, 8]]

export class UnysEvoShow {
  cancelled = false
  private message = ''
  private black = 1
  private flash = 0
  private white = 0
  private play = 0 // avancée du mouvement du décor
  private frame = 0
  private shown: 0 | 1 = 0
  private pieces: UnysPieces | null = null
  private sys: ParticleSystem
  private since = -1 // images depuis le début de la transformation
  private cues: EvoCue[] = []
  private run: Generator<void, void, void>
  private answer: { ok: boolean; message: string } | null = null
  private readonly mons: [Img, Img]

  constructor(
    spa: Uint8Array,
    private readonly flashFrames: number,
    private readonly texts: { evolving: string; stopped: string },
    mons: [Img, Img]
  ) {
    this.sys = new ParticleSystem(parseSpa(spa), 0)
    this.mons = [square(mons[0]), square(mons[1])]
    this.run = this.main()
  }

  /** Touche retour : seulement pendant la transformation. */
  cancel(): void {
    if (this.since < 0 || this.cancelled) return
    this.cancelled = true
    this.run = this.stop()
  }

  result(ok: boolean, message: string): void {
    this.answer = { ok, message }
  }

  step(): EvoCue[] {
    this.frame++
    this.run.next()
    if (this.since >= 0) {
      for (const [at, id] of EVENTS) if (at === this.since && id < this.sys.spa.resources.length) this.sys.createEmitter(id, [0, 0, 0])
      this.since++
    }
    this.sys.update()
    const out = this.cues
    this.cues = []
    return out
  }

  private *tween(n: number, f: (k: number) => void): Generator<void> {
    for (let i = 1; i <= n; i++) (f(i / n), yield)
  }

  private *wait(n: number): Generator<void> {
    for (let i = 0; i < n; i++) yield
  }

  private *main(): Generator<void> {
    yield* this.tween(16, (k) => (this.black = 1 - k))
    this.message = this.texts.evolving
    this.cues.push({ kind: 'cry', which: 0 })
    yield* this.wait(90)
    this.cues.push({ kind: 'bgm' })
    yield* this.wait(40)
    this.message = ''
    this.since = 0
    yield* this.tween(16, (k) => (this.white = k))
    yield* this.wait(8)
    const pieces = (this.pieces = new UnysPieces())
    while (!pieces.done) (pieces.step(), yield)
    yield* this.wait(30)
    // le décor s'emballe (cinq fois sa vitesse) jusqu'au blanc, puis revient (deux fois)
    const end = this.flashFrames - 1
    yield* this.tween(Math.ceil(end / 5), (k) => (this.play = Math.round(k * end)))
    this.sys.emitters.length = 0
    this.pieces = null
    this.shown = 1
    this.white = 1
    yield* this.wait(3)
    yield* this.tween(Math.ceil(end / 2), (k) => (this.play = Math.round((1 - k) * end)))
    yield* this.tween(32, (k) => (this.white = 1 - k))
    this.since = -1
    this.cues.push({ kind: 'cry', which: 1 })
    yield* this.wait(60)
    this.cues.push({ kind: 'evolve' })
    while (!this.answer) yield
    if (this.answer.ok) this.cues.push({ kind: 'fanfare' })
    else this.shown = 0
    this.message = this.answer.message
    yield* this.wait(90)
    this.cues.push({ kind: 'end' })
  }

  private *stop(): Generator<void> {
    this.cues.push({ kind: 'stopBgm' })
    yield* this.tween(8, (k) => (this.flash = k))
    this.since = -1
    this.sys.emitters.length = 0
    this.pieces = null
    this.shown = 0
    this.white = 1
    yield* this.tween(12, (k) => ((this.flash = 1 - k), (this.white = 1 - k)))
    this.cues.push({ kind: 'cry', which: 0 })
    this.message = this.texts.stopped
    yield* this.wait(90)
    this.cues.push({ kind: 'end' })
  }

  draw(kit: UnysKit, stage: Stage, frame: Img): Img {
    const out = base(stage, this.play, this.frame)
    if (this.pieces) this.drawPieces(out, this.pieces)
    else mon(out, this.mons[this.shown], this.white)
    sparks(out, this.sys)
    veil(out, 255, this.flash)
    talk(out, kit, frame, this.message)
    veil(out, 0, this.black)
    return out
  }

  private drawPieces(out: Img, pieces: UnysPieces): void {
    const focal = 96 / TAN
    // le bas du sprite pas encore parti
    const top = Math.round((pieces.rows * 96) / ROWS)
    const white = pieces.white / 31
    const paint = (src: Img, sx: number, sy: number, sw: number, sh: number, x: number, y: number, w: number, h: number): void => {
      for (let dy = Math.max(0, Math.round(y)); dy < Math.min(192, Math.round(y + h)); dy++)
        for (let dx = Math.max(0, Math.round(x)); dx < Math.min(256, Math.round(x + w)); dx++) {
          const u = Math.min(95, Math.floor(sx + ((dx + 0.5 - x) * sw) / w))
          const v = Math.min(95, Math.floor(sy + ((dy + 0.5 - y) * sh) / h))
          const s = (Math.max(0, v) * 96 + Math.max(0, u)) * 4
          if (!src.rgba[s + 3]) continue
          const d = (dy * 256 + dx) * 4
          for (let c = 0; c < 3; c++) out.rgba[d + c] = src.rgba[s + c] + (255 - src.rgba[s + c]) * white
        }
    }
    const depth = (p: Piece): number => (p.state === 'wait' ? -1e9 : p.pos[2])
    for (const p of [...pieces.list].sort((a, b) => depth(a) - depth(b))) {
      if (p.state === 'wait' && p.row >= pieces.rows) continue
      const k = focal / Math.max(1, 100 - p.pos[2])
      const size = (WIDTH / ROWS) * k
      const cell = 96 / ROWS
      paint(this.mons[p.changed ? 1 : 0], p.col * cell, p.row * cell, cell, cell, 128 + p.pos[0] * k - size / 2, 96 - (p.pos[1] - 0.5) * k - size / 2, size, size)
    }
    if (pieces.rows < ROWS) {
      const full = (WIDTH * focal) / 100
      paint(this.mons[0], 0, top, 96, 96 - top, 128 - full / 2, 97.3 - full / 2 + (top * full) / 96, full, ((96 - top) * full) / 96)
    }
  }
}
