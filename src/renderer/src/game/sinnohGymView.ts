// Pose et anime les pièces mobiles d'une arène de Sinnoh (images tirées des modèles de la ROM) avec leurs bruitages.
import type { GymData, GymState } from '@shared/sinnohGym'
import type { GymPiece } from '@shared/sinnohGymArt'
import { BALL_END, ballFrame, gymSprites, gymView, type GymView } from '@shared/sinnohGymScene'
import { BAG_SWING, bagTravel, PRESS, struckFrom, TOPPLE, TOPPLE_DELAY } from '@shared/sinnohGymMotion'
import { audio } from '../audio'

const FPS = 30 // cadence du jeu d'origine

type Img = import('phaser').GameObjects.Image
export type ViewScene = Pick<import('phaser').Scene, 'add' | 'textures' | 'events'>

/** Mouvement en cours : `t` images du jeu écoulées ; il dure `frames`. */
interface Motion { frames: number; t: number; apply(v: GymView, t: number): void; end?(): void }

let seq = 0

export class SinnohGymView {
  private sprites = new Map<string, Img>()
  private keys = new Map<string, string>()
  private motions: Motion[] = []
  private view: GymView
  private alive = true

  constructor(private scene: ViewScene, private data: GymData, private state: GymState, private width: number) {
    this.view = gymView(data, state)
    const id = seq++
    for (const [name, piece] of Object.entries(data.art?.pieces ?? {})) this.load(`gym${id}-${name}`, name, piece)
    const update = (_: number, delta: number): void => this.update(delta)
    scene.events.on('update', update)
    scene.events.once('shutdown', () => {
      this.alive = false
      scene.events.off('update', update)
      for (const key of this.keys.values()) scene.textures.remove(key)
    })
  }

  /** true : les images de cette arène existent (sinon la scène garde ses formes simples). */
  get drawn(): boolean {
    return Object.keys(this.data.art?.pieces ?? {}).length > 0
  }

  private load(key: string, name: string, piece: GymPiece): void {
    const image = new Image()
    image.onload = () => {
      if (!this.alive) return
      const texture = this.scene.textures.addImage(key, image)
      for (let k = 0; texture && k < piece.frames; k++) texture.add(k, 0, k * piece.w, 0, piece.w, piece.h)
      this.keys.set(name, key)
      this.draw()
    }
    image.src = `data:image/png;base64,${piece.png}`
  }

  private sound(name: string): void {
    const id = this.data.art?.se[name]
    if (id !== undefined) void audio.playSe(id)
  }

  private draw(): void {
    const seen = new Set<string>()
    for (const s of gymSprites(this.data, this.state, this.view, this.width)) {
      const key = this.keys.get(s.piece)
      const piece = this.data.art?.pieces[s.piece]
      if (!key || !piece) continue
      seen.add(s.key)
      let img = this.sprites.get(s.key)
      if (!img) this.sprites.set(s.key, (img = this.scene.add.image(0, 0, key)))
      if (s.crop) {
        const frame = `c${s.key}`
        const texture = this.scene.textures.get(key)
        if (!texture.has(frame)) texture.add(frame, 0, s.crop[0], s.crop[1], 16, 16)
        img.setFrame(frame).setOrigin(0, 0)
      } else img.setFrame(s.frame ?? 0).setOrigin(piece.ax / piece.w, piece.ay / piece.h)
      img.setPosition(s.x, s.y).setDepth(s.depth).setAngle(s.angle ?? 0).setAlpha(s.alpha ?? 1)
    }
    for (const [name, img] of this.sprites)
      if (!seen.has(name)) {
        img.destroy()
        this.sprites.delete(name)
      }
  }

  private update(delta: number): void {
    if (!this.motions.length) return
    const view = gymView(this.data, this.state)
    // un mouvement qui finit peut en lancer d'autres
    const running = this.motions
    this.motions = []
    const kept = running.filter((m) => {
      m.t = Math.min(m.frames, m.t + (delta * FPS) / 1000)
      if (m.t < m.frames) {
        m.apply(view, m.t)
        return true
      }
      m.end?.()
      return false
    })
    for (const m of this.motions) m.apply(view, 0)
    this.motions = [...kept, ...this.motions]
    this.view = view
    this.draw()
  }

  /** Coup dans un sac qui ne peut pas bouger : il se balance sur place. */
  nudge(x: number, y: number, dir: string): void {
    const bag = this.view.bags.findIndex((b) => b[0] === x && b[1] === y)
    if (bag < 0) return
    this.sound('kick')
    const piece = `near${struckFrom[dir]}`
    this.motions.push({ frames: BAG_SWING.near, t: 0, apply: (v, t) => (v.swing = { bag, piece, frame: t }) })
  }

  // le sac arrêté finit de se balancer, une image par image
  private settle(bag: number, side: string, from: number): void {
    const frames = Math.ceil(BAG_SWING.far - from)
    if (frames > 0) this.motions.push({ frames, t: 0, apply: (v, t) => (v.swing = { bag, piece: `far${side}`, frame: from + t }) })
  }

  // la pile attend quatre images puis s'écroule et disparaît
  private topple([x, y]: [number, number, number]): void {
    this.motions.push({ frames: TOPPLE_DELAY + TOPPLE, t: 0, apply: (v, t) => {
      v.tires = [...v.tires, [x, y, t < TOPPLE_DELAY ? -1 : t - TOPPLE_DELAY]]
    } })
    this.motions.push({ frames: TOPPLE_DELAY, t: 0, apply: () => undefined, end: () => this.sound('topple') })
  }

  /** Nouvel état du mécanisme : ce qui a changé glisse, tourne, monte ou casse depuis l'ancien. */
  change(state: GymState): void {
    const from = this.view
    this.state = state
    const to = gymView(this.data, state)
    const go = (frames: number, apply: Motion['apply'], end?: () => void): void => {
      if (frames > 0) this.motions.push({ frames, t: 0, apply, end })
    }
    const mix = (a: number, b: number, k: number): number => a + (b - a) * k
    this.motions = this.motions.filter((m) => m.frames === BALL_END) // les éclatements se terminent seuls
    if (from.hour !== to.hour || from.minute !== to.minute) {
      // l'horloge avance toujours, de deux minutes par image
      const start = from.hour * 60 + from.minute
      const length = (to.hour * 60 + to.minute - start + 720) % 720
      this.sound('clock')
      go(Math.ceil(length / 2), (v, t) => {
        const at = start + Math.min(length, t * 2)
        v.hour = (at / 60) % 12
        v.minute = at % 60
      }, () => this.sound('clockEnd'))
    }
    if (this.data.kind === 'pastoria' && from.water !== to.water) {
      this.sound('water')
      go(Math.abs(to.water - from.water), (v, t) => (v.water = from.water + Math.sign(to.water - from.water) * t))
    }
    if (this.data.kind === 'sunyshore' && from.turn !== to.turn) {
      // quart de tour (16 images par quart) par le plus court, sauf le demi-tour
      let d = (((to.turn - from.turn) % 4) + 4) % 4
      if (d === 3) d = -1
      this.sound('gear')
      go(Math.abs(d) * 16, (v, t) => (v.turn = from.turn + (Math.sign(d) * t) / 16))
    }
    const move = from.bags.findIndex((b, i) => to.bags[i] && (b[0] !== to.bags[i][0] || b[1] !== to.bags[i][1]))
    if (move >= 0) {
      const [a, b] = [from.bags[move], to.bags[move]]
      const length = (Math.abs(b[0] - a[0]) + Math.abs(b[1] - a[1])) * 16
      const path = bagTravel(length / 16)
      const side = struckFrom[b[0] > a[0] ? 'right' : b[0] < a[0] ? 'left' : b[1] > a[1] ? 'down' : 'up']
      const frames = path.length - 1
      const gone = from.tires.find((p) => !to.tires.some((q) => q[0] === p[0] && q[1] === p[1]))
      this.sound('kick')
      let slid = false
      go(frames, (v, t) => {
        const at = path[Math.min(frames, Math.floor(t))]
        const k = at.px / length
        if (t >= 30 && !slid) {
          slid = true
          this.sound('slide')
        }
        v.swing = { bag: move, piece: `far${side}`, frame: at.anim }
        v.bags = v.bags.map((p, i) => (i === move ? [mix(a[0], b[0], k), mix(a[1], b[1], k)] : p))
        if (gone) v.tires = [...v.tires, [gone[0], gone[1], -1]]
      }, () => {
        this.sound('kick')
        this.sound('hit')
        this.settle(move, side, path[path.length - 1].anim)
        if (gone) this.topple(gone)
      })
    }
    from.plates.forEach((a, i) => {
      const b = to.plates[i]
      if (!b || (a[0] === b[0] && a[1] === b[1])) return
      const frames = Math.ceil((Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1])) * 16) / 8)
      this.sound('lift')
      go(frames, (v, t) => (v.plates = v.plates.map((p, j) => (j === i ? [mix(a[0], b[0], t / frames), mix(a[1], b[1], t / frames)] : p))), () => this.sound('liftStop'))
    })
    from.press.forEach((a, level) => {
      const b = to.press[level]
      if (this.data.kind !== 'pastoria' || a === b) return
      go(PRESS, (v, t) => (v.press = v.press.map((p, l) => (l === level ? mix(a, b, t / PRESS) : p))))
    })
    for (const [x, y] of from.balls) {
      if (to.balls.some((b) => b[0] === x && b[1] === y)) continue
      this.sound('snow')
      go(BALL_END, (v, t) => (v.balls = [...v.balls, [x, y, ballFrame(t)]]))
    }
    // tant que rien n'a bougé on montre encore l'ancienne vue
    const first = gymView(this.data, state)
    for (const m of this.motions) m.apply(first, m.t)
    this.view = first
    this.draw()
  }
}
