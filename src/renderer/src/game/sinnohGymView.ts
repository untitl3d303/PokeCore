// Pose et anime les pièces mobiles d'une arène de Sinnoh (images tirées des modèles de la ROM) avec leurs bruitages.
import { GYM_WATER, type GymData, type GymState } from '@shared/sinnohGym'
import type { GymPiece } from '@shared/sinnohGymArt'
import { BALL_END, ballFrame, gymPlane, gymSprites, gymView, type GymView } from '@shared/sinnohGymScene'
import { FLOOR_H, floorAhead, floorShown, plateFrames, rideAt, VIEW_DELAY, viewFrames } from '@shared/sinnohGymLift'
import { BAG_SWING, bagTravel, PRESS, struckFrom, TOPPLE, TOPPLE_DELAY } from '@shared/sinnohGymMotion'
import { audio } from '../audio'
import { GymGround } from './gymGround'
import { nudge } from './liftSprite'
import { GymWaterLayer } from './sinnohGymWaterLayer'

const FPS = 30 // cadence du jeu d'origine

type Img = import('phaser').GameObjects.Image
export type ViewScene = Pick<import('phaser').Scene, 'add' | 'textures' | 'events' | 'children'>

/** Le joueur et les personnages de Joliberges, prêtés par la scène. */
export interface GymCast {
  player(): { x: number; y: number }
  person(id: number): import('phaser').GameObjects.Sprite | undefined
}

/** Mouvement en cours : `t` images du jeu écoulées ; il dure `frames`. */
interface Motion { frames: number; t: number; apply(v: GymView, t: number): void; end?(): void }

let seq = 0

export class SinnohGymView {
  private sprites = new Map<string, Img>()
  private keys = new Map<string, string>()
  private motions: Motion[] = []
  private view: GymView
  private alive = true
  private water: GymWaterLayer | null = null
  private front = 0
  private waiting: (() => void)[] = []
  private ground: GymGround | null = null
  private under: { plate: number; to: [number, number, number] } | null = null // plateforme sous le joueur, à plat
  private moved = new Set<number>() // personnages déplacés par la perspective

  /** `onWater` : l'eau de Verchamps est montrée à cette hauteur. */
  constructor(private scene: ViewScene, private data: GymData, private state: GymState, private width: number, private onWater?: (water: number) => void, private cast?: GymCast) {
    this.view = gymView(data, state)
    const { relief, pieces } = data.art ?? {}
    if (relief && pieces?.water) this.water = new GymWaterLayer(scene, relief, pieces.water, this.view.water, state.level)
    const id = seq++
    for (const [name, piece] of Object.entries(data.art?.pieces ?? {})) this.load(`gym${id}-${name}`, name, piece)
    if (data.kind === 'canalave') {
      this.ground = new GymGround(scene)
      void audio.warmSe(Object.values(data.art?.se ?? {})) // le grincement est long à préparer
    }
    const update = (_: number, delta: number): void => this.update(delta)
    const follow = (): void => this.follow()
    scene.events.on('update', update)
    if (this.ground) scene.events.on('postupdate', follow) // une fois le joueur avancé
    const end = (): void => {
      if (!this.alive) return
      this.alive = false
      scene.events.off('update', update)
      scene.events.off('postupdate', follow)
      this.ground?.reset()
      if (this.humming) {
        this.humming = false
        audio.stopSe()
      }
      this.release()
      for (const key of this.keys.values()) scene.textures.remove(key)
    }
    // scene.remove n'émet que « destroy », une scène relancée que « shutdown »
    scene.events.once('shutdown', end)
    scene.events.once('destroy', end)
  }

  /** Joliberges : points dont le joueur dépasse le plan regardé (la vue le suit avec retard). */
  get rise(): number {
    return this.data.kind === 'canalave' ? this.view.height - this.view.view : 0
  }

  /** Fin d'un trajet à plat : la plateforme reste au bout de son rail. Dit par la scène, jamais deviné d'après la place
   * du joueur : touche maintenue, son pas suivant commence dans la même image. */
  arrive(): void {
    if (!this.under) return
    this.view.plates[this.under.plate] = [...this.under.to]
    this.under = null
    this.landed()
  }

  // Joliberges : les étages glissent les uns sur les autres quand le joueur marche ou monte
  private follow(): void {
    const at = this.cast?.player()
    if (!at || !this.drawn) return
    this.view.eye = [at.x, at.y - 8]
    if (this.under) {
      // comme la console : elle reste exactement sous lui
      const { plate, to } = this.under
      this.view.plates[plate] = [(at.x - 8) / 16, (at.y - 16) / 16, to[2]]
    }
    if (!this.view.view && !this.view.height) {
      this.ground?.reset()
    } else {
      const { scale, place } = gymPlane(this.data, this.view, 0)
      this.ground?.show(place, scale)
    }
    this.draw()
    this.people()
  }

  // pendant un trajet, chacun reste sur son étage ; ceux qu'on laisse en dessous s'effacent
  private people(): void {
    const { view, data, cast } = this
    if (data.kind !== 'canalave' || !cast) return
    for (const [id, floor] of data.people) {
      const s = cast.person(id)
      if (!s?.visible) continue
      const at = floor * FLOOR_H
      if (view.height === at && view.view === at) {
        if (!this.moved.delete(id)) continue
        s.setScale(1).setAlpha(1).setDepth(s.y / 1000)
        nudge(s, 0, 0)
        continue
      }
      this.moved.add(id)
      const { scale, place } = gymPlane(data, view, at)
      const [x, y] = place([s.x, s.y - 8])
      s.setScale(scale).setAlpha(floorShown(floor, view.height) ? Math.max(0, Math.min(1, 1 - (view.height - at) / FLOOR_H)) : 0)
      nudge(s, (x - s.x) / scale, (y + 8 * scale - s.y) / scale)
      if (floorAhead(floor, view.height)) s.setDepth(61 + floor)
      else if (s.depth > 60) s.setDepth(s.y / 1000)
    }
  }

  /** true : les images de cette arène existent (sinon la scène garde ses formes simples). */
  get drawn(): boolean {
    return Object.keys(this.data.art?.pieces ?? {}).length > 0 && (this.data.kind !== 'pastoria' || !!this.water)
  }

  private release(): void {
    for (const done of this.waiting.splice(0)) done()
  }

  /** Attend la fin des mouvements en cours. */
  still(): Promise<void> {
    return this.motions.length && this.alive ? new Promise((done) => this.waiting.push(done)) : Promise.resolve()
  }

  private load(key: string, name: string, piece: GymPiece): void {
    const image = new Image()
    image.onload = () => {
      if (!this.alive) return
      const texture = this.scene.textures.addImage(key, image)
      for (let k = 0; texture && k < piece.frames; k++) {
        const cols = piece.cols ?? piece.frames
        texture.add(k, 0, (k % cols) * piece.w, Math.floor(k / cols) * piece.h, piece.w, piece.h)
      }
      this.keys.set(name, key)
      this.draw()
    }
    image.src = `data:image/png;base64,${piece.png}`
  }

  private sound(name: string): void {
    const id = this.data.art?.se[name]
    if (id !== undefined) void audio.playSe(id)
  }

  // Grincement de la plateforme : une boucle sans fin dans la ROM, à couper à l'arrivée (même s'il a tardé à se préparer)
  private humming = false
  private hum(): void {
    const id = this.data.art?.se.lift
    this.humming = true
    if (id !== undefined) void audio.playSe(id).then(() => this.humming || audio.stopSe())
  }

  private landed(): void {
    this.humming = false
    audio.stopSe()
    this.sound('liftStop')
  }

  private draw(): void {
    if (this.water) {
      // tant que l'eau bouge, on garde le décor de devant du niveau quitté
      const at = this.view.water / GYM_WATER
      if (Number.isInteger(at)) this.front = at
      this.water.set(this.view.water, this.front)
      this.onWater?.(this.view.water)
    }
    const seen = new Set<string>()
    for (const s of gymSprites(this.data, this.state, this.view, this.width)) {
      const key = this.keys.get(s.piece)
      const piece = this.data.art?.pieces[s.piece]
      if (!key || !piece) continue
      seen.add(s.key)
      let img = this.sprites.get(s.key)
      if (!img) this.sprites.set(s.key, (img = this.scene.add.image(0, 0, key)))
      img.setFrame(s.frame ?? 0).setOrigin(piece.ax / piece.w, piece.ay / piece.h)
      img.setPosition(s.x, s.y).setDepth(s.depth).setAngle(s.angle ?? 0).setAlpha(s.alpha ?? 1).setScale(s.scale ?? 1)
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
    view.eye = this.view.eye
    this.view = view
    if (!this.ground) this.draw() // sinon dessiné une fois le joueur avancé
    if (!this.motions.length) this.release()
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
  change(state: GymState, ridden = -1): void {
    const from = this.view
    this.state = state
    const to = gymView(this.data, state)
    const go = (frames: number, apply: Motion['apply'], end?: () => void): void => {
      if (frames > 0) this.motions.push({ frames, t: 0, apply, end })
    }
    const mix = (a: number, b: number, k: number): number => a + (b - a) * k
    this.motions = this.motions.filter((m) => m.frames === BALL_END) // les éclatements se terminent seuls
    this.under = null
    if (this.humming) {
      // trajet interrompu : son grincement n'aurait plus de fin
      this.humming = false
      audio.stopSe()
    }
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
      // comme la console : le bouton s'enfonce d'abord, puis l'eau bouge d'une unité par image
      this.sound('water')
      go(PRESS + Math.abs(to.water - from.water), (v, t) => (v.water = from.water + Math.sign(to.water - from.water) * Math.max(0, t - PRESS)))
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
      if (!b || (a[0] === b[0] && a[1] === b[1] && a[2] === b[2])) return
      const length = Math.max(Math.abs(b[0] - a[0]) * 16, Math.abs(b[1] - a[1]) * 16, Math.abs(b[2] - a[2]) * FLOOR_H)
      this.hum()
      if (i === ridden && a[2] === b[2] && this.cast) {
        this.under = { plate: i, to: b }
        return
      }
      let stopped = false
      go(a[2] !== b[2] ? viewFrames(length) : plateFrames(length) + 1, (v, t) => {
        const k = rideAt(length, t)
        const h = mix(a[2], b[2], k)
        v.plates = v.plates.map((p, j) => (j === i ? [mix(a[0], b[0], k), mix(a[1], b[1], k), h] : p))
        if (i === ridden) {
          v.height = h * FLOOR_H
          v.view = mix(a[2], b[2], rideAt(length, t - VIEW_DELAY)) * FLOOR_H
        }
        if (k === 1 && !stopped) {
          stopped = true
          this.landed()
        }
      }, () => stopped || this.landed())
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
    first.eye = from.eye
    this.view = first
    if (!this.ground) this.draw()
  }
}
