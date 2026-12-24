// Scène d'évolution de la console (écran du haut, 30 images par seconde) : bandes noires, silhouettes blanches qui
// rétrécissent et grandissent de plus en plus vite, particules de la ROM, éclair blanc. Logique pure : l'écran
// appelle step() à chaque image, joue les demandes qu'il rend, puis dessine avec draw().
import { dialog } from './dsBoxes'
import { blit, wrapDs, type Img } from './dsImg'
import { drawSystem, stamp } from './gen4Effect/draw'
import { ParticleSystem } from './dsEffect/particles'
import { parseSpa } from './dsEffect/spa'
import { DS_DIALOG, type DsUi } from './dsUi'

export type EvoCue =
  | { kind: 'cry'; which: 0 | 1 } // 0 : avant, 1 : après
  | { kind: 'se'; id: number } // rangs de la table des sons (900 et suivants : ceux de cette scène)
  | { kind: 'bgm' } | { kind: 'stopBgm' } | { kind: 'fanfare' }
  | { kind: 'evolve' } // appliquer l'évolution, puis appeler result()
  | { kind: 'end' }

export const EVO_SE = { start: 900, shift: 901, flash: 902, reveal: 903 }
const BAND = 40 // hauteur des bandes noires pendant la transformation
const FLOOR = 160 // bas de la fenêtre visible hors transformation (la boîte de texte occupe le reste)
const CENTER = { x: 128, y: 80 }
const FULL = 256 // échelle entière, comme le jeu

export class EvolutionShow {
  cancelled = false
  private scale: [number, number] = [FULL, 0]
  private white = 0 // silhouettes blanches, de 0 à 1
  private bgWhite = 0
  private black = 0
  private band = 0
  private windowed = true
  private text = ''
  private shown = 0
  private frame = 0
  private sys: ParticleSystem
  private cues: EvoCue[] = []
  private run: Generator<void, void, void>
  private alternating = false
  private answer: { ok: boolean; message: string } | null = null

  constructor(
    spa: Uint8Array,
    private readonly texts: { evolving: string; congrats: string; stopped: string },
    private readonly name: string,
    private readonly into: string,
    private readonly mons: [Img, Img]
  ) {
    this.sys = new ParticleSystem(parseSpa(spa), 0)
    this.run = this.main()
  }

  /** Touche retour : seulement pendant que les deux formes alternent. */
  cancel(): void {
    if (!this.alternating) return
    this.alternating = false
    this.cancelled = true
    this.run = this.stop()
  }

  result(ok: boolean, message: string): void {
    this.answer = { ok, message }
  }

  step(): EvoCue[] {
    this.frame++
    if (this.shown < this.text.length) this.shown++
    this.run.next()
    this.sys.update()
    const out = this.cues
    this.cues = []
    return out
  }

  private fill(line: string): string {
    return line.replace(/\{101:0[^}]*\}/g, this.name).replace(/\{101:1[^}]*\}/g, this.into).replace(/\{[^}]*\}/g, '')
  }

  private say(line: string): void {
    this.text = this.fill(line)
    this.shown = 0
  }

  private cue(c: EvoCue): void {
    this.cues.push(c)
  }

  private emit(...ids: number[]): void {
    // position demandée par le jeu pour tous ses émetteurs : 8 pixels au-dessus du centre
    for (const i of ids) if (i < this.sys.spa.resources.length) this.sys.createEmitter(i, [0, 0, 0], (e) => (e.pos = [0, 8 * 172, 0]))
  }

  private *wait(n: number): Generator<void> {
    for (let i = 0; i < n; i++) yield
  }

  private *read(extra: number): Generator<void> {
    while (this.shown < this.text.length) yield
    yield* this.wait(extra)
  }

  private *tween(n: number, f: (k: number) => void): Generator<void> {
    for (let i = 1; i <= n; i++) {
      f(i / n)
      yield
    }
  }

  private *main(): Generator<void> {
    this.black = 1
    yield* this.tween(8, (k) => (this.black = 1 - k))
    this.say(this.texts.evolving)
    this.cue({ kind: 'cry', which: 0 })
    yield* this.read(45)
    this.cue({ kind: 'bgm' })
    yield* this.wait(20)
    this.emit(0)
    this.cue({ kind: 'se', id: EVO_SE.start })
    for (let i = 0; i < 40; i++) {
      this.white = Math.min(1, (i + 1) / 32)
      this.band = Math.min(BAND, this.band + 2)
      yield
    }
    this.emit(1, 2, 7, 8, 9, 11)
    this.cue({ kind: 'se', id: EVO_SE.shift })
    this.alternating = true
    let delta = 8
    let [small, big]: (0 | 1)[] = [0, 1]
    // l'une rétrécit pendant que l'autre grandit ; à chaque aller-retour, deux fois plus vite
    while (this.sys.emitters.length) {
      const s = this.scale.slice() as [number, number]
      s[small] = Math.max(0, s[small] - delta)
      s[big] = Math.min(FULL, s[big] + delta)
      this.scale = s
      if (s[small] === 0) {
        if (small === 1 && delta < 64) delta *= 2
        ;[small, big] = [big, small]
      }
      yield
    }
    this.alternating = false
    this.emit(3, 4, 5, 6, 10)
    this.cue({ kind: 'se', id: EVO_SE.flash })
    this.scale = [0, FULL]
    yield* this.tween(24, (k) => (this.bgWhite = k))
    for (let i = 0; i < 24; i++) {
      this.band = Math.max(0, this.band - 2)
      yield
    }
    this.emit(12)
    this.cue({ kind: 'se', id: EVO_SE.reveal })
    yield* this.tween(40, (k) => ((this.bgWhite = 1 - k), (this.white = 1 - k)))
    while (this.sys.emitters.length) yield
    this.cue({ kind: 'cry', which: 1 })
    yield* this.wait(45)
    this.cue({ kind: 'evolve' })
    while (!this.answer) yield
    if (this.answer.ok) {
      this.say(this.texts.congrats)
      this.cue({ kind: 'fanfare' })
    } else {
      this.scale = [FULL, 0]
      this.say(this.answer.message)
    }
    yield* this.read(75)
    this.cue({ kind: 'end' })
  }

  private *stop(): Generator<void> {
    this.cue({ kind: 'stopBgm' })
    yield* this.tween(4, (k) => (this.bgWhite = k))
    this.sys.emitters.length = 0
    this.scale = [FULL, 0]
    this.band = 0
    this.white = 1
    yield* this.tween(12, (k) => ((this.bgWhite = 1 - k), (this.white = 1 - k)))
    this.cue({ kind: 'cry', which: 0 })
    yield* this.wait(30)
    this.say(this.texts.stopped)
    yield* this.read(60)
    this.cue({ kind: 'end' })
  }

  /** Écran de 256 x 192 ; `dialogY` : haut de la boîte de texte. */
  draw(skin: DsUi<Img>, bg: Img): Img {
    const out: Img = { width: 256, height: 192, rgba: new Uint8Array(bg.rgba) }
    const toward = (v: number, k: number, from = 0, to = 192): void => {
      if (k <= 0) return
      for (let i = from * 1024; i < to * 1024; i += 4) for (let c = 0; c < 3; c++) out.rgba[i + c] += (v - out.rgba[i + c]) * k
    }
    toward(255, this.bgWhite)
    this.mons.forEach((img, i) => {
      const s = this.scale[i] / FULL
      if (s > 0) stamp(out, img, { x: CENTER.x, y: CENTER.y, sx: s, sy: s, tint: this.white > 0 ? { color: 0x7fff, amount: this.white } : null })
    })
    drawSystem(out, this.sys)
    // fenêtre : hors de la bande visible, noir sous la boîte de texte
    if (this.windowed) for (let y = 0; y < 192; y++) if (y < this.band || y >= FLOOR - this.band) {
      for (let i = y * 1024; i < (y + 1) * 1024; i += 4) out.rgba.set([0, 0, 0, 255], i)
    }
    const lines = this.text ? wrapDs(skin.fonts.message, this.text.slice(0, this.shown), DS_DIALOG.textWidth).slice(-2) : []
    const box: Img = { width: 256, height: 192, rgba: new Uint8Array(256 * 192 * 4) }
    dialog(skin, box, lines)
    blit(out, box, 0, 0)
    toward(0, this.black)
    return out
  }
}
