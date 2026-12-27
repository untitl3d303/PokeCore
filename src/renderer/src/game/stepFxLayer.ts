// Effets de terrain sous les personnages (héros, habitants, compagnon, amis) : herbes qui bougent et cachent les
// jambes, traces, éclaboussures, ondulations, poussière et ombre au saut, reflets. Branché sur la scène par une seule
// ligne : tout est suivi d'après la position des personnages après chaque image.
// Comme sur console : « case actuelle » = case visée dès le début du pas, « précédente » = case quittée (à l'arrêt : la même).
import Phaser from 'phaser'
import { audio } from '../audio'
import { spriteDepth } from '@shared/elevation'
import { DS_SNOW } from '@shared/sinnohField'
import * as R from '@shared/stepFxRules'
import { addFxTextures, loadStepFx, type StepFxAssets } from './stepFxAssets'
import { FxSprite, GBA_MS } from './stepFxSprites'
import { StepFxReflections } from './stepFxReflect'
import { liftOf } from './liftSprite'

const TILE = 16

export interface FxActor {
  hero?: boolean
  sprite: Phaser.GameObjects.Sprite
  x: number // pieds au sol (sans l'arc d'un saut) : milieu de la case, bas de la case
  y: number
  elev: number
  jumping?: boolean
  bike?: boolean
}
export interface FxHost {
  actors(): FxActor[]
  behaviorAt(x: number, y: number): number
  reflectRows(x: number, y: number): number[] | null
}

interface Cell {
  x: number
  y: number
}
type Held = 'sandPile' | 'shortGrass' | 'shallow' | 'hotSprings'
interface State {
  cell: Cell
  dest: Cell | null
  from: Cell | null // case de départ d'un saut
  dir: number // 1 bas, 2 haut, 3 gauche, 4 droite (dernier pas)
  cropped: boolean
  held: Partial<Record<Held, { fx: FxSprite; at: string }>>
  shadow: FxSprite | null
  seen: number
}
// genre de touffe d'une case : son image, ou rien
const grassKind = (b: number): number | null => (R.isLongGrass(b) ? R.FXO.longGrass : R.isTallGrass(b) ? R.FXO.tallGrass : R.isSwampGrass(b) ? R.SWAMP_GRASS : null)

interface Grass {
  fx: FxSprite
  kind: number
  front?: FxSprite // skin composé : pointes d'herbe devant les pieds (la touffe entière passe derrière)
  cell: Cell
  long: boolean
  owner: Phaser.GameObjects.Sprite
  elev: number
  dy: number // décalage des pieds de l'image (compagnon)
  moved: boolean
}
interface Shot {
  fx: FxSprite
  depth: number
  kind: 'once' | 'print' | 'bubble'
  x: number
  y: number
  owner?: Phaser.GameObjects.Sprite // suit ce personnage (éclaboussure de flaque)
}

const same = (a: Cell, b: Cell): boolean => a.x === b.x && a.y === b.y
const centre = (c: Cell): { x: number; y: number } => ({ x: c.x * TILE + 8, y: c.y * TILE + 8 })
const bottom = (c: Cell): number => (c.y + 1) * TILE

// Skins composés (« Mon personnage », amis) : corps souvent trapus, la touffe de la console cachait tout le bas et le
// personnage semblait coupé. Seules ces lignes du bas de la touffe restent devant : jambes visibles, pieds dans l'herbe.
const SKIN_GRASS_ROWS = 2
const isCustomSkin = (s: Phaser.GameObjects.Sprite): boolean => s.texture.key.startsWith('avatar-')

export class StepFxLayer {
  private assets: StepFxAssets | null = null
  private states = new Map<Phaser.GameObjects.Sprite, State>()
  private grass: Grass[] = []
  private shots: Shot[] = []
  private frame = 0
  private reflections: StepFxReflections

  constructor(private scene: Phaser.Scene, private host: FxHost) {
    this.reflections = new StepFxReflections(scene, (x, y) => host.reflectRows(x, y))
    const onUpdate = (_t: number, delta: number): void => this.update(Math.min(delta, 100))
    scene.events.on('postupdate', onUpdate)
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      scene.events.off('postupdate', onUpdate)
      this.states.clear()
      this.grass = []
      this.shots = []
    })
    void loadStepFx().then((a) => {
      if (!a || !scene.sys?.isActive()) return
      addFxTextures(scene, a)
      this.assets = a
    })
  }

  private update(delta: number): void {
    if (!this.assets) return
    this.frame++
    for (const a of this.host.actors()) {
      if (!a.sprite.active || !a.sprite.visible) continue
      this.follow(a, delta)
    }
    for (const [sprite, st] of this.states) {
      if (st.seen === this.frame) continue
      this.forget(sprite, st)
    }
    this.updateGrass(delta)
    this.updateShots(delta)
  }

  private forget(sprite: Phaser.GameObjects.Sprite, st: State): void {
    for (const h of Object.values(st.held)) h.fx.destroy()
    st.shadow?.destroy()
    if (st.cropped && sprite.active) sprite.setCrop()
    this.reflections.drop(sprite)
    this.states.delete(sprite)
  }

  private follow(a: FxActor, delta: number): void {
    const gx = (a.x - 8) / TILE
    const gy = a.y / TILE - 1
    const here = { x: Math.round(gx), y: Math.round(gy) }
    let st = this.states.get(a.sprite)
    if (st && !a.jumping && !st.from && Math.abs(gx - st.cell.x) + Math.abs(gy - st.cell.y) > 2.5) {
      this.forget(a.sprite, st) // téléporté : comme une apparition
      st = undefined
    }
    if (!st) {
      st = { cell: here, dest: null, from: null, dir: 1, cropped: false, held: {}, shadow: null, seen: this.frame }
      this.states.set(a.sprite, st)
      this.spawnGrass(a, here, true)
    }
    st.seen = this.frame
    if (a.jumping) st.from ??= st.dest ?? st.cell
    else if (st.from) {
      const from = st.from
      st.from = null
      st.dest = null
      st.cell = here
      if (!same(from, here)) this.land(a, here)
    } else this.walk(a, st, gx, gy)
    const cur = st.dest ?? st.cell
    const beh = this.host.behaviorAt(cur.x, cur.y)
    const prevBeh = this.host.behaviorAt(st.cell.x, st.cell.y)
    this.cover(a, st, R.isLongGrass(beh) && R.isLongGrass(prevBeh))
    this.shadow(a, st)
    this.hold(a, st, 'sandPile', R.isDeepSand(beh) && R.isDeepSand(prevBeh), R.FXO.sandPile, 0, 2, delta)
    this.hold(a, st, 'shortGrass', R.isShortGrass(beh) && R.isShortGrass(prevBeh), R.FXO.shortGrass, 0, 8, delta)
    this.hold(a, st, 'shallow', R.isShallow(beh) && R.isShallow(prevBeh), R.FXO.splash, 1, 4, delta)
    this.hold(a, st, 'hotSprings', R.isHotSprings(beh) && R.isHotSprings(prevBeh), R.FXO.hotSprings, 0, 8, delta)
    const water = [st.cell, cur].flatMap((c) => [1, 2].map((i) => this.host.behaviorAt(c.x, c.y + i))).find(R.isReflective)
    this.reflections.update(a, water === undefined ? null : R.isIce(water) ? 'ice' : 'water', this.assets!.meta.reflect)
  }

  private walk(a: FxActor, st: State, gx: number, gy: number): void {
    const dx = gx - st.cell.x
    const dy = gy - st.cell.y
    if (Math.abs(dx) < 0.02 && Math.abs(dy) < 0.02) {
      st.dest = null
      return
    }
    const across = Math.abs(dx) >= Math.abs(dy)
    const to = { x: st.cell.x + (across ? Math.sign(dx) : 0), y: st.cell.y + (across ? 0 : Math.sign(dy)) }
    if (!st.dest || !same(st.dest, to)) {
      const lastDir = st.dir
      st.dir = across ? (dx < 0 ? 3 : 4) : dy < 0 ? 2 : 1
      st.dest = to
      this.beginStep(a, st.cell, to, st.dir, lastDir)
    }
    if (Math.abs(across ? dx : dy) >= 0.98) {
      const from = st.cell
      st.cell = to
      st.dest = null
      this.finishStep(a, from, to)
    }
  }

  private beginStep(a: FxActor, from: Cell, to: Cell, dir: number, lastDir: number): void {
    const was = this.host.behaviorAt(from.x, from.y)
    const beh = this.host.behaviorAt(to.x, to.y)
    this.spawnGrass(a, to, false)
    if (was === DS_SNOW) {
      const fx = this.make(a.bike ? R.SNOW_TRACKS : R.SNOW_PRINTS, dir)
      if (fx) this.shot(fx, 'print', centre(from).x, centre(from).y, spriteDepth(from.y * TILE, a.elev) - 0.0001, a)
    } else if (R.isDeepSand(was) || R.isSand(was)) {
      const turns = this.assets!.meta.bikeTurns
      const id = a.bike ? R.FXO.bikeTracks : R.isDeepSand(was) ? R.FXO.deepPrints : R.FXO.sandPrints
      const fx = this.make(id, a.bike ? R.bikeTrack(turns, lastDir, dir) : dir)
      if (fx) this.shot(fx, 'print', centre(from).x, centre(from).y, spriteDepth(from.y * TILE, a.elev) - 0.0001, a)
    }
    if (R.isPuddle(was) && R.isPuddle(beh)) this.splash(a)
  }

  private finishStep(a: FxActor, from: Cell, to: Cell): void {
    const was = this.host.behaviorAt(from.x, from.y)
    const beh = this.host.behaviorAt(to.x, to.y)
    if (R.isPuddle(was) && R.isPuddle(beh)) this.splash(a)
    this.arrive(a, to, beh)
    if (R.isSeaweed(beh)) this.once(a, R.FXO.bubbles, centre(to).x, to.y * TILE, to, 'bubble')
    if (R.isAshGrass(beh)) this.once(a, R.FXO.ash, centre(to).x, centre(to).y, to)
  }

  private land(a: FxActor, to: Cell): void {
    const beh = this.host.behaviorAt(to.x, to.y)
    const kind = R.landingFx(beh)
    const low = kind === 'jumpLongGrass' || kind === 'bigSplash' ? 8 : 12
    this.once(a, R.FXO[kind], centre(to).x, to.y * TILE + low, to)
    this.spawnGrass(a, to, true)
    this.arrive(a, to, beh)
  }

  private arrive(a: FxActor, to: Cell, beh: number): void {
    if (!R.hasRipples(beh)) return
    const fx = this.make(R.FXO.ripple)
    if (fx) this.shot(fx, 'once', centre(to).x, bottom(to) - 2, spriteDepth(to.y * TILE, a.elev) - 0.00005, a)
  }

  private make(id: number, anim = 0): FxSprite | null {
    return FxSprite.make(this.scene, this.assets!, id, anim)
  }

  private shot(fx: FxSprite, kind: Shot['kind'], x: number, y: number, depth: number, a: FxActor): Shot {
    fx.place(x, y, depth, liftOf(a.sprite))
    const s: Shot = { fx, kind, x, y: y - liftOf(a.sprite), depth }
    this.shots.push(s)
    return s
  }

  // Effet joué une fois sur une case, devant le personnage.
  private once(a: FxActor, id: number, x: number, y: number, c: Cell, kind: Shot['kind'] = 'once'): void {
    const fx = this.make(id)
    if (fx) this.shot(fx, kind, x, y, spriteDepth(bottom(c), a.elev) + 0.0006, a)
  }

  // Bruit de flaque : pour le héros seulement (le suiveur le doublerait).
  private splashSound(a: FxActor): void {
    const se = this.assets?.meta.puddleSe
    if (a.hero && se != null) void audio.playSe(se)
  }

  // Étincelle demandée par un script (objet trouvé, passage secret).
  sparkle(x: number, y: number): void {
    const fx = this.assets && this.make(R.FXO.sparkle)
    if (!fx) return
    fx.place((x + 0.5) * TILE, (y + 0.5) * TILE, 90, 0)
    this.shots.push({ fx, kind: 'once', x: (x + 0.5) * TILE, y: (y + 0.5) * TILE, depth: 90 })
  }

  private splash(a: FxActor): void {
    this.splashSound(a)
    const fx = this.make(R.FXO.splash)
    if (fx) this.shot(fx, 'once', a.x, a.y - 4, a.sprite.depth + 0.00002, a).owner = a.sprite
  }

  private spawnGrass(a: FxActor, c: Cell, still: boolean): void {
    const beh = this.host.behaviorAt(c.x, c.y)
    const kind = grassKind(beh)
    if (kind === null) return
    const long = kind === R.FXO.longGrass
    const old = this.grass.find((g) => g.owner === a.sprite && same(g.cell, c))
    if (old) this.removeGrass(old)
    const fx = this.make(kind)
    if (!fx) return
    if (still) fx.end()
    const g: Grass = { fx, kind, cell: c, long, owner: a.sprite, elev: a.elev, dy: a.sprite.y - a.y, moved: false }
    this.grass.push(g)
    this.placeGrass(g, 1)
  }

  // Devant qui est sur la case, derrière qui est plus bas ; les hautes herbes passent derrière pendant leur 1re image.
  private placeGrass(g: Grass, index: number): void {
    const meta = this.assets!.meta
    const swamp = g.kind === R.SWAMP_GRASS ? meta.swamp : undefined
    const board = swamp ? { down: swamp.down, depth: 0 } : meta.billboard
    const skin = !board && !g.long && isCustomSkin(g.owner)
    const behind = !!swamp || (!board && !g.long && (index === 0 || skin))
    const base = spriteDepth(bottom(g.cell) + g.dy + (board?.depth ?? 0), g.elev)
    const at = centre(g.cell)
    g.fx.place(at.x, at.y + (board?.down ?? 0), base + (behind ? -0.0005 : 0.0005), liftOf(g.owner))
    this.placeFront(g, skin && index !== 0, base + 0.0005)
    // personnages plus grands (DS) : l'herbe devant eux ne monte pas plus haut que ce qui est caché
    const low = this.assets!.meta.longCover
    if (g.long && low) g.fx.img.setCrop(0, g.fx.img.frame.realHeight - low, g.fx.img.frame.realWidth, low)
  }

  private placeFront(g: Grass, on: boolean, depth: number): void {
    if (!on) {
      g.front?.destroy()
      g.front = undefined
      return
    }
    g.front ??= this.make(R.FXO.tallGrass) ?? undefined
    if (!g.front) return
    g.front.copyTime(g.fx)
    const { x, y } = centre(g.cell)
    g.front.place(x, y, depth, liftOf(g.owner))
    const { realWidth: w, realHeight: h } = g.front.img.frame
    g.front.img.setCrop(0, h - SKIN_GRASS_ROWS, w, SKIN_GRASS_ROWS)
  }

  private removeGrass(g: Grass): void {
    g.fx.destroy()
    g.front?.destroy()
    this.grass.splice(this.grass.indexOf(g), 1)
  }

  private updateGrass(delta: number): void {
    for (const g of [...this.grass]) {
      const st = this.states.get(g.owner)
      const beh = this.host.behaviorAt(g.cell.x, g.cell.y)
      const at = g.fx.tick(delta)
      if (st && !same(st.cell, g.cell) && !(st.dest && same(st.dest, g.cell))) g.moved = true
      if (!st || grassKind(beh) !== g.kind || (g.moved && at.done)) this.removeGrass(g)
      else this.placeGrass(g, at.done ? 1 : at.index)
    }
  }

  private updateShots(delta: number): void {
    for (const s of [...this.shots]) {
      const at = s.fx.tick(delta)
      let done = at.done
      if (s.kind === 'print') {
        done = s.fx.t > 56
        s.fx.img.setVisible(s.fx.t <= 40 || Math.floor(s.fx.t) % 2 === 0)
      } else if (s.kind === 'bubble') s.fx.img.setY((s.y -= delta / GBA_MS / 2))
      else if (s.owner?.active) s.fx.img.setPosition(s.owner.x, s.owner.y - liftOf(s.owner) - 4).setDepth(s.owner.depth + 0.00002)
      if (!done) continue
      s.fx.destroy()
      this.shots.splice(this.shots.indexOf(s), 1)
    }
  }

  // Très hautes herbes : le bas du personnage est caché (16 pixels sur GBA).
  private cover(a: FxActor, st: State, on: boolean): void {
    if (on) {
      const off = a.sprite.y - a.y
      a.sprite.setCrop(0, 0, a.sprite.frame.realWidth, Math.max(0, a.sprite.frame.realHeight - (this.assets!.meta.longCover ?? 16) - off))
    } else if (st.cropped) a.sprite.setCrop()
    st.cropped = on
  }

  private shadow(a: FxActor, st: State): void {
    const c = { x: Math.round((a.x - 8) / TILE), y: Math.round(a.y / TILE - 1) }
    const on = !!a.jumping && !R.hidesShadow(this.host.behaviorAt(c.x, c.y))
    if (!on) {
      st.shadow?.destroy()
      st.shadow = null
      return
    }
    st.shadow ??= this.make(a.sprite.frame.realWidth > 16 ? R.FXO.shadowL : R.FXO.shadowM)
    st.shadow?.place(a.x, a.y - 4, a.sprite.depth - 0.00002, liftOf(a.sprite))
  }

  // Effet qui reste avec le personnage tant qu'il est sur ce terrain (rejoué à chaque case).
  private hold(a: FxActor, st: State, key: Held, on: boolean, id: number, anim: number, up: number, delta: number): void {
    let h = st.held[key]
    if (!on) {
      h?.fx.destroy()
      delete st.held[key]
      return
    }
    const cur = st.dest ?? st.cell
    const at = `${cur.x},${cur.y}`
    if (!h) {
      const fx = this.make(id, anim)
      if (!fx) return
      if (key !== 'shallow') fx.end()
      h = st.held[key] = { fx, at }
    } else if (h.at !== at) {
      h.at = at
      h.fx.restart()
      if (key === 'shallow') this.splashSound(a)
    }
    h.fx.tick(delta)
    h.fx.place(a.sprite.x, a.y - up, a.sprite.depth + 0.00001, liftOf(a.sprite))
  }
}
