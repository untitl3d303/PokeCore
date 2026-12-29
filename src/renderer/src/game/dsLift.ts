// Plateforme élévatrice de Platine (Île de Fer, Ligue) : posée à l'étage du joueur, elle l'emporte quand il marche dessus.
import { liftFloor, liftMemo, liftStops, liftUpAt, onLift, type DsLiftData } from '@shared/dsLift'
import { gymPoint } from '@shared/sinnohGymArt'
import { audio } from '../audio'

const FPS = 30 // cadence du jeu d'origine
const DEPTH = 0.01 // sur le décor, sous les personnages

type LiftScene = Pick<import('phaser').Scene, 'add' | 'textures' | 'events'>
interface LiftFloor { width: number; lift?: number[]; liftOver?: number[] }
interface Memo { get(): number | undefined; set(memo: number): void }

let seq = 0

export class DsLift {
  private up: boolean
  private height: number
  private image: import('phaser').GameObjects.Image | null = null
  private base: number[]
  private trip: { from: number; to: number; ticks: number; t: number; done: () => void } | null = null
  private alive = true

  constructor(scene: LiftScene, private map: LiftFloor, private data: DsLiftData, x: number, y: number, private memo?: Memo) {
    this.base = map.lift ?? []
    this.up = liftUpAt(data, this.base, map.width, x, y, memo?.get())
    this.height = this.up ? data.high : data.low
    if (!onLift(data, x, y)) memo?.set(liftMemo(data, this.up))
    this.place()
    const key = `ds-lift${seq++}`
    this.load(scene, key)
    const update = (_: number, delta: number): void => this.update(delta)
    scene.events.on('update', update)
    const end = (): void => {
      if (!this.alive) return
      this.alive = false
      scene.events.off('update', update)
      if (this.trip) audio.stopSe()
      this.trip?.done()
      this.trip = null
      if (scene.textures.exists(key)) scene.textures.remove(key)
    }
    // scene.remove n'émet que « destroy », une scène relancée que « shutdown »
    scene.events.once('shutdown', end)
    scene.events.once('destroy', end)
  }

  private load(scene: LiftScene, key: string): void {
    const { piece } = this.data
    if (!piece) return
    const png = new Image()
    png.onload = () => {
      if (!this.alive) return
      scene.textures.addImage(key, png)
      this.image = scene.add.image(0, 0, key).setOrigin(piece.ax / piece.w, piece.ay / piece.h).setDepth(DEPTH)
      this.place()
    }
    png.src = `data:image/png;base64,${piece.png}`
  }

  // le sol de ses cases suit : la scène y pose le joueur à chaque image
  private place(): void {
    this.map.lift = this.map.liftOver = liftFloor(this.data, this.base, this.map.width, this.height)
    const [x, y] = gymPoint(this.data.at[0], this.data.at[1], this.height)
    this.image?.setPosition(x, Math.round(y))
  }

  /** Vrai si le bord de la plateforme arrête ce pas. */
  stops(fx: number, fy: number, tx: number, ty: number): boolean {
    return liftStops(this.data, this.map.lift ?? this.base, this.map.width, fx, fy, tx, ty)
  }

  /** Change d'étage en `ticks` images du jeu ; `se` = grincement en boucle, `stop` = choc de l'arrivée. */
  async ride(ticks: number, se: number, stop: number): Promise<void> {
    if (!this.alive || this.trip || (this.up && this.data.oneWay)) return
    const to = this.up ? this.data.low : this.data.high
    const trip = new Promise<void>((done) => { this.trip = { from: this.height, to, ticks, t: 0, done } })
    void audio.playSe(se).then(() => this.trip || !this.alive || audio.stopSe()) // prêt après l'arrivée : coupé
    await trip
    if (!this.alive) return
    audio.stopSe()
    void audio.playSe(stop)
  }

  private update(delta: number): void {
    const { trip } = this
    if (!trip) return
    trip.t = Math.min(trip.ticks, trip.t + (delta * FPS) / 1000)
    this.height = trip.from + ((trip.to - trip.from) * trip.t) / trip.ticks
    this.place()
    if (trip.t < trip.ticks) return
    this.trip = null
    this.up = !this.up
    this.memo?.set(liftMemo(this.data, this.up))
    trip.done()
  }
}
