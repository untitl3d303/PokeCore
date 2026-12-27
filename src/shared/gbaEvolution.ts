// Scène d'évolution de la GBA, image par image (60 par seconde) : fond qui tourne et change de couleurs, étincelles
// (montée en spirale, chute, cercles, gerbe), silhouettes blanches qui grandissent et rétrécissent. Logique pure :
// l'écran appelle step(), joue les demandes rendues, puis dessine avec draw().
import type { EvoCue } from './dsEvolution'
import type { Img } from './dsImg'
import { drawBackground, GBA_SCENE, paste, put, type Background, type Veil } from './gbaEvoDraw'
import { newSparkle, stepSparkle, type Sparkle } from './gbaEvoSparkles'

export interface GbaEvolutionArt {
  terrain: string // PNG 240x112
  tiles: string // base64, 4 bits par point
  maps: string[] // deux cartes de 32x32 cases (base64)
  introPal: number[]
  animPal: number[]
  rhythm: number[][] // [premier rang, dernier, tours, attente]
  ranks: number[][] // rangs de couleurs dans animPal
  sparkle: { pixels: number[]; palette: number[] }
  backdrop: number // 0xrrggbb
  texts: { evolving: string; congrats: string; stopped: string }
  sounds: { intro: number; loop: number; done: number; spiral: number; arc: number; circle: number; spray: number; shine: number }
  emerald: boolean
}

export type GbaCue = EvoCue | { kind: 'intro' }

export interface MonImage {
  still: Img // 64x64
  /** Émeraude : l'entrée animée, une image par tour (surface 128x128 déjà déformée et son décalage). */
  anim?: { img: Img; dx: number; dy: number }[]
}

interface Fade {
  veil: Veil
  from: number
  to: number
  delay: number
  t: number
}

export { GBA_SCENE }
const MON = { x: 120, y: 64 }
const TEXT_DELAY = 2 // images par lettre (supposé : vitesse de texte moyenne)
const CRY = 60 // supposé : durée d'un cri

export class GbaEvolutionShow {
  cancelled = false
  cancellable = false
  private frame = 0
  private run: Generator<void, void, void>
  private cues: GbaCue[] = []
  private answer: { ok: boolean; message: string } | null = null
  private introLeft = -1
  private text = ''
  private shown = 0
  // voiles de couleur : écran entier, décor, fond animé, monstres, étincelles
  private veil = { screen: { y: 16, to: 0 }, terrain: { y: 0, to: 0 }, anim: { y: 0, to: 0 }, mon: { y: 0, to: 0 }, spark: { y: 0, to: 0 } }
  private fades: Fade[] = []
  private sparkles: Sparkle[] = []
  // fond animé
  private bgOn = false
  private bgPal: number[]
  private angle = 0
  private pal = { on: false, wait: 0, timer: 0, stage: 0, control: 0, cycles: 0 }
  // formes : échelle de 0 à 256, visible ou non
  private scale: [number, number] = [256, 256]
  private visible: [boolean, boolean] = [true, false]
  private playing: { which: 0 | 1; at: number } | null = null
  private tiles: Uint8Array
  private maps: Uint8Array[]

  constructor(
    readonly art: GbaEvolutionArt,
    private readonly name: string,
    private readonly into: string,
    private readonly terrain: Img,
    private readonly mons: [MonImage, MonImage],
    private readonly random: () => number = Math.random
  ) {
    const bytes = (s: string): Uint8Array => Uint8Array.from(atob(s), (c) => c.charCodeAt(0))
    this.tiles = bytes(art.tiles)
    this.maps = art.maps.map(bytes)
    this.bgPal = art.introPal.slice()
    this.run = this.main()
  }

  /** Lignes du message affiché, au rythme des lettres. */
  lines(): string[] {
    return this.text.slice(0, this.shown).split('\n').slice(-2)
  }

  /** Durée du jingle d'introduction, en images : la musique commence après. */
  introLength(frames: number): void {
    this.introLeft = frames
  }

  result(ok: boolean, message: string): void {
    this.answer = { ok, message }
  }

  /** Touche B : seulement pendant que les deux formes alternent. */
  cancel(): void {
    if (!this.cancellable) return
    this.cancellable = false
    this.cancelled = true
    this.run = this.stop()
  }

  step(): GbaCue[] {
    this.frame++
    if (this.frame % TEXT_DELAY === 0 && this.shown < this.text.length) this.shown++
    this.run.next()
    this.tick()
    const out = this.cues
    this.cues = []
    return out
  }

  private tick(): void {
    for (const f of this.fades) {
      f.t++
      if (f.t < f.delay + 2) continue
      f.t = 0
      f.veil.y = f.to > f.from ? Math.min(f.to, f.veil.y + 2) : Math.max(f.to, f.veil.y - 2)
    }
    this.fades = this.fades.filter((f) => f.veil.y !== f.to)
    this.sparkles = this.sparkles.filter((s) => stepSparkle(s))
    if (this.playing) this.playing.at++
    if (!this.bgOn) return
    this.angle = (this.angle + 5) & 255
    const p = this.pal
    if (!p.on || p.wait++ < 20) return
    const [first, last, cycles, delay] = this.art.rhythm[p.control]
    if (p.timer++ <= delay) return
    if (p.stage === last) {
      if (++p.cycles === cycles) (p.cycles = 0), p.control++
      p.stage = first
    } else {
      this.bgPal = this.art.ranks[p.stage].map((r) => this.art.animPal[r])
      p.timer = 0
      p.stage++
    }
    if (p.control >= this.art.rhythm.length) p.on = false
  }

  private fade(veil: Veil, from: number, to: number, color: number, delay = 0): void {
    veil.y = from
    veil.to = color
    this.fades = this.fades.filter((f) => f.veil !== veil)
    this.fades.push({ veil, from, to, delay, t: 0 })
  }

  private cue(c: GbaCue): void {
    this.cues.push(c)
  }

  private say(line: string): void {
    this.text = line.replace('{STR1}', this.name).replace('{STR2}', this.into)
    this.shown = 0
  }

  private *wait(n: number): Generator<void> {
    for (let i = 0; i < n; i++) yield
  }

  private *written(): Generator<void> {
    while (this.shown < this.text.length) yield
  }

  private *faded(): Generator<void> {
    while (this.fades.length) yield
  }

  private *cry(which: 0 | 1): Generator<void> {
    this.cue({ kind: 'cry', which })
    const anim = this.mons[which].anim
    if (anim) this.playing = { which, at: 0 }
    yield* this.wait(Math.max(CRY, anim?.length ?? 0))
    this.playing = null
  }

  private sparkle(kind: Sparkle['kind'], a = 0, b = 0): void {
    this.sparkles.push(newSparkle(kind, a, b, this.random))
  }

  private stopBg(): void {
    this.bgOn = false
    this.pal.on = false
  }

  private *main(): Generator<void> {
    this.fade(this.veil.screen, 16, 0, 0)
    yield* this.faded()
    this.say(this.art.texts.evolving)
    yield* this.written()
    yield* this.cry(0)
    this.cue({ kind: 'intro' })
    while (this.introLeft < 0) yield
    yield* this.wait(this.introLeft)
    this.cue({ kind: 'bgm' })
    this.fade(this.veil.terrain, 0, 16, 0, 4)
    yield* this.faded()
    this.bgOn = true
    this.pal = { on: true, wait: 0, timer: 0, stage: 0, control: 0, cycles: 0 }
    // spirale qui monte, pendant que la forme de départ blanchit
    this.cue({ kind: 'se', id: this.art.sounds.spiral })
    this.fade(this.veil.mon, 0, 16, 255, 10)
    for (let t = 0; t < 64; t++) {
      if ((t & 7) === 0) for (let i = 0; i < 4; i++) this.sparkle('spiral', 2 * (t & 0x78) + 64 * i)
      yield
    }
    yield* this.wait(96)
    this.cue({ kind: 'se', id: this.art.sounds.arc })
    for (let t = 0; t < 96; t++) {
      if (t < 6) for (let i = 0; i < 9; i++) this.sparkle('arc', 16 * i)
      yield
    }
    // les deux formes alternent, de plus en plus vite
    this.cancellable = true
    this.veil.mon = { y: 16, to: 255 }
    this.visible = [true, true]
    this.scale = [256, 16]
    let dir = false
    for (let speed = 8; speed < 128; ) {
      speed += 2
      dir = !dir
      yield
      const [grow, shrink] = dir ? [1, 0] : [0, 1]
      for (let done = false; !done; ) {
        const s: [number, number] = [this.scale[0], this.scale[1]]
        s[grow] = s[grow] < 256 - speed ? s[grow] + speed : 256
        s[shrink] = s[shrink] > 16 + speed ? s[shrink] - speed : 16
        this.scale = s
        done = s[grow] === 256 && s[shrink] === 16
        yield
      }
    }
    this.cancellable = false
    this.visible = [false, true]
    this.scale = [256, 256]
    this.cue({ kind: 'se', id: this.art.sounds.circle })
    for (let t = 0; t < 48; t++) {
      if (t === 0 || t === 32) for (let i = 0; i < 16; i++) this.sparkle('circle', i * 16, t ? 8 : 4)
      yield
    }
    // gerbe et éclair : le fond passe au blanc, puis tout revient en douceur
    this.pal.on = false
    this.bgPal = this.bgPal.map(() => 0)
    this.fade(this.veil.anim, 0, 16, 255)
    this.fade(this.veil.spark, 0, 16, 255)
    this.cue({ kind: 'se', id: this.art.sounds.spray })
    for (let t = 0; t < 128; t++) {
      if (t === 0) for (let i = 0; i < 8; i++) this.sparkle('spray')
      else if (t < 50) this.sparkle('spray')
      if (t === 32) for (const v of [this.veil.anim, this.veil.spark, this.veil.mon]) this.fade(v, 16, 0, 255, 16)
      yield
    }
    yield* this.faded()
    this.cue({ kind: 'se', id: this.art.sounds.shine })
    yield* this.wait(30)
    this.cue({ kind: 'stopBgm' })
    this.stopBg()
    this.sparkles = []
    this.fade(this.veil.terrain, 16, 0, 0)
    yield* this.faded()
    yield* this.cry(1)
    this.cue({ kind: 'evolve' })
    while (!this.answer) yield
    if (this.answer.ok) {
      this.say(this.art.texts.congrats)
      this.cue({ kind: 'fanfare' })
    } else {
      this.visible = [true, false]
      this.say(this.answer.message)
    }
    yield* this.leave(200)
  }

  private *stop(): Generator<void> {
    this.cue({ kind: 'stopBgm' })
    this.stopBg()
    this.sparkles = []
    this.visible = [true, false]
    this.scale = [256, 256]
    this.veil.anim = { y: 0, to: 0 }
    this.fade(this.veil.terrain, 16, 0, 255)
    this.fade(this.veil.mon, 16, 0, 255)
    yield* this.faded()
    yield* this.cry(0)
    this.say(this.art.texts.stopped)
    yield* this.leave(90)
  }

  private *leave(read: number): Generator<void> {
    yield* this.written()
    yield* this.wait(read)
    this.fade(this.veil.screen, 0, 16, 0)
    yield* this.faded()
    this.cue({ kind: 'end' })
  }

  private background(): Background {
    return {
      terrain: this.terrain,
      veil: this.bgOn ? this.veil.anim : this.veil.terrain,
      anim: this.bgOn ? { angle: this.angle, tiles: this.tiles, maps: this.maps, palette: this.bgPal, backdrop: this.art.backdrop } : null
    }
  }

  /** Scène de cols x rows points de console ; les 48 rangées du bas sont celles de la boîte de texte. */
  draw(cols: number, rows: number): Img {
    const out: Img = { width: cols, height: rows, rgba: new Uint8Array(cols * rows * 4) }
    const ox = Math.floor((cols - GBA_SCENE.w) / 2)
    const oy = Math.floor((rows - GBA_SCENE.box - GBA_SCENE.h) / 2)
    drawBackground(out, ox, oy, this.background())
    for (const i of [0, 1] as const) {
      if (!this.visible[i]) continue
      const playing = this.playing?.which === i ? this.mons[i].anim?.[Math.min(this.playing.at, this.mons[i].anim!.length - 1)] : undefined
      if (playing) paste(out, playing.img, ox + MON.x + playing.dx, oy + MON.y + playing.dy, 256, this.veil.mon)
      else paste(out, this.mons[i].still, ox + MON.x, oy + MON.y, this.scale[i], this.veil.mon)
    }
    const star = this.art.sparkle
    // les étincelles de devant en dernier
    for (const s of [...this.sparkles].sort((a, b) => b.depth - a.depth)) {
      if (s.hidden) continue
      for (let dy = -4; dy < 4; dy++)
        for (let dx = -4; dx < 4; dx++) {
          const u = ((dx * s.matrix) >> 8) + 4
          const v = ((dy * s.matrix) >> 8) + 4
          if (u < 0 || v < 0 || u >= 8 || v >= 8 || !star.pixels[v * 8 + u]) continue
          const x = ox + s.x + s.x2 + dx
          const y = oy + s.y + s.y2 + dy
          if (x < 0 || y < 0 || x >= cols || y >= rows) continue
          const c = star.palette[star.pixels[v * 8 + u]]
          put(out, (y * cols + x) * 4, c & 31, (c >> 5) & 31, (c >> 10) & 31, this.veil.spark)
        }
    }
    const screen = this.veil.screen
    if (screen.y) for (let i = 0; i < out.rgba.length; i += 4) for (let k = 0; k < 3; k++) out.rgba[i + k] += ((screen.to - out.rgba[i + k]) * screen.y) >> 4
    return out
  }
}
