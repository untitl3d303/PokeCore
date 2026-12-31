// Mécanismes à deux positions des arènes de Johto : fils, leviers et chariots d'Écorcia ; plateau de Mauville.
// L'état est dans les variables de la partie ; les fils reviennent au départ quand on entre par la porte, comme dans le
// jeu, et le plateau est là où se trouve le héros à l'arrivée.
import { johtoSpiders, JOHTO_PLATE, JOHTO_SPIDERS, JOHTO_SWITCHES } from '@shared/sinnohRun/johtoGyms'
import { onUpperFloor, plateOnArrival } from '@shared/johtoFloors'
import type { DecorPatch, DecorPiece, JohtoDecor, JohtoRide } from '@shared/johtoDecor'
import { JOHTO_MECA_SE } from '@shared/johtoSongs'
import type Phaser from 'phaser'
import { audio } from '../audio'
import { romImage } from './johtoDecor'
import { nudge } from './liftSprite'

type Sprite = Phaser.GameObjects.Sprite
type Image = Phaser.GameObjects.Image
type State = () => { vars: Record<number, number> } | null | undefined
interface Cell { x: number; y: number }

export interface Mecas {
  rails: (switches: number) => void
  ride: (station: number, way: number) => Promise<void>
  plate: (up: boolean) => Promise<void>
}

const SPEED = 60 // pixels par seconde : 2 par image à 30 images sur DS
const STEP_MS = 100 // une image de marche du chariot
const STEP_ON_MS = 270
const PLATE_MS = 1000
const PLATE_RISE = 278 // course à l'écran : 464 de hauteur, vue en biais
const PLATE_DARK = 0.5 // la salle d'en bas, vue de tout en haut
const FLOOR = 0.00001 // au-dessus de l'image de la carte, sous les personnages

/** Joue `step` à chaque image pendant `ms`, puis rend la main (même si la scène disparaît). */
function during(scene: Phaser.Scene, ms: number, step: (elapsed: number) => void): Promise<void> {
  const start = performance.now()
  const tick = (): void => step(Math.min(ms, performance.now() - start))
  scene.events.on('update', tick)
  return new Promise((done) => setTimeout(() => {
    scene.events.off('update', tick)
    if (scene.sys.isActive()) step(ms)
    done()
  }, ms))
}

const ARRIVE_MS = 270 // quatre secousses à la butée

/** Rejoue un bruit tant que le mécanisme bouge ; la fonction rendue le coupe (aussi à la disparition de la scène). */
function humming(scene: Phaser.Scene, se: number): () => void {
  let on = true
  let timer: ReturnType<typeof setTimeout> | undefined
  const again = (): void => void audio.playSe(se).then((seconds) => {
    if (on && seconds > 0) timer = setTimeout(again, Math.max(200, seconds * 1000))
  })
  const stop = (): void => {
    if (!on) return
    on = false
    clearTimeout(timer)
    scene.events.off('shutdown', stop)
    audio.stopSe()
  }
  scene.events.once('shutdown', stop)
  again()
  return stop
}

/** Entré par une porte ? (le trajet d'un chariot, lui, recharge la carte loin d'elles) */
export const byDoor = (at: Cell | undefined, doors: Cell[]): boolean => !!at && doors.some((d) => Math.abs(d.x - at.x) + Math.abs(d.y - at.y) <= 2)

/** Point du trajet à la distance `far` (en pixels) de son départ. */
export function alongPath(path: [number, number][], far: number): Cell {
  for (let i = 1; i < path.length; i++) {
    const [ax, ay] = path[i - 1]
    const [bx, by] = path[i]
    const length = Math.hypot(bx - ax, by - ay) * 16
    if (far < length || i === path.length - 1) {
      const k = Math.min(1, far / length)
      return { x: (ax + (bx - ax) * k) * 16 + 8, y: (ay + (by - ay) * k) * 16 }
    }
    far -= length
  }
  return { x: path[0][0] * 16 + 8, y: path[0][1] * 16 }
}

const pathLength = (path: [number, number][]): number =>
  path.slice(1).reduce((sum, [x, y], i) => sum + Math.hypot(x - path[i][0], y - path[i][1]) * 16, 0)

export function startJohtoMecas(scene: Phaser.Scene, decor: JohtoDecor, state: State, player: () => Sprite | undefined, entered: boolean, spawn?: Cell, people: () => Sprite[] = () => []): Mecas {
  const vars = state()?.vars ?? {}
  if (entered && decor.web) [vars[JOHTO_SWITCHES], vars[JOHTO_SPIDERS]] = [0, 0]
  if (decor.floors && spawn) vars[JOHTO_PLATE] = plateOnArrival(decor.floors, spawn, !!vars[JOHTO_PLATE], entered) ? 1 : 0

  // Écorcia : fils et leviers
  let rail: Image | null = null
  let wanted = 0
  const rails = (switches: number): void => {
    wanted = switches & 3
    const patch = decor.web?.rails[wanted]
    const show = (key?: string): void => {
      rail?.destroy()
      rail = key && patch ? scene.add.image(patch.x, patch.y, key).setOrigin(0, 0).setDepth(FLOOR) : null
    }
    if (!patch) return show()
    romImage(scene, patch.pngBase64, (key) => void (wanted === (switches & 3) && show(key)))
  }

  // Écorcia : les quatre chariots à leur station
  const carts: { station: number; image: Image; keys: string[] }[] = []
  const web = decor.web
  const origin = (p: DecorPiece): [number, number] => [p.ax / p.w, p.ay / p.h]
  if (web?.frames.length) {
    const keys: string[] = []
    let left = web.frames.length
    web.frames.forEach((frame, k) => romImage(scene, frame.pngBase64, (key) => {
      keys[k] = key
      if (--left) return
      for (const station of johtoSpiders(vars)) {
        const from = web.rides[station]?.find((r): r is JohtoRide => !!r)?.path[0]
        if (!from) continue
        const image = scene.add.image(from[0] * 16 + 8, from[1] * 16, keys[0]).setOrigin(...origin(web.frames[0])).setDepth(FLOOR * 3)
        carts.push({ station, image, keys })
      }
    }))
    rails(vars[JOHTO_SWITCHES] ?? 0)
  }

  const ride = async (station: number, way: number): Promise<void> => {
    const hero = player()
    const got = web?.rides[station]?.[way]
    const cart = carts.find((c) => c.station === station)
    if (!hero || !got) return
    const behind = got.to < station ? 16 : 0 // vers le bas, le héros voyage une case derrière le chariot
    const length = pathLength(got.path)
    // un pas sur le chariot, puis le trajet le long des fils
    const from = { x: hero.x, y: hero.y }
    const on = alongPath(got.path, 0)
    await during(scene, STEP_ON_MS, (t) => {
      const k = t / STEP_ON_MS
      hero.setPosition(from.x + (on.x - from.x) * k, from.y + (on.y + behind + 16 - from.y) * k)
    })
    const quiet = humming(scene, JOHTO_MECA_SE.cart)
    await during(scene, (length / SPEED) * 1000, (t) => {
      const at = alongPath(got.path, (t * SPEED) / 1000)
      hero.setPosition(at.x, at.y + behind + 16).setDepth(100.01)
      if (!cart || !web) return
      const k = cart.keys.length > 1 ? 1 + (Math.floor(t / STEP_MS) % (cart.keys.length - 1)) : 0
      cart.image.setPosition(at.x, at.y).setTexture(cart.keys[k]).setOrigin(...origin(web.frames[k])).setDepth(100.009)
    })
    quiet()
    if (cart) cart.station = got.to
    const cam = scene.cameras.main // le chariot bute à l'arrivée
    if (scene.sys.isActive()) cam.shake(ARRIVE_MS, 0.004)
    await new Promise((done) => setTimeout(done, ARRIVE_MS))
  }

  // Mauville : la passerelle descend vers le héros et la salle s'éloigne (ou l'inverse)
  let upper: Image | null = null
  let dark: Phaser.GameObjects.Rectangle | null = null
  let height = vars[JOHTO_PLATE] ? 1 : 0 // place de la passerelle : 0 hors de vue, 1 à hauteur du héros
  const level = (patch: DecorPatch, k: number): void => {
    height = k
    upper?.setY(patch.y - PLATE_RISE * (1 - k)).setVisible(k > 0)
    dark?.setAlpha(PLATE_DARK * k)
  }
  const build = (patch: DecorPatch, done: () => void): void =>
    romImage(scene, patch.pngBase64, (key) => {
      dark ??= scene.add.rectangle(0, 0, 4096, 4096, 0x000000).setOrigin(0, 0).setDepth(FLOOR * 1.5).setAlpha(0)
      upper ??= scene.add.image(patch.x, patch.y, key).setOrigin(0, 0).setDepth(FLOOR * 2).setVisible(false)
      done()
    })
  if (decor.upper && vars[JOHTO_PLATE]) build(decor.upper, () => level(decor.upper!, 1))

  // Les personnages de l'étage suivent la passerelle. La caméra les ignore : ni leur visibilité ni leurs drapeaux ne changent.
  const floors = decor.floors
  const follow = (): void => {
    const eye = scene.cameras.main
    for (const s of floors ? people() : []) {
      if (!onUpperFloor(floors!, { x: Math.floor(s.x / 16), y: Math.round(s.y / 16) - 1 })) continue
      if (height > 0) s.cameraFilter &= ~eye.id
      else eye.ignore(s)
      nudge(s, 0, -PLATE_RISE * (1 - height))
    }
  }
  if (floors) {
    follow() // avant la première image affichée
    scene.events.on('postupdate', follow)
    scene.events.once('shutdown', () => scene.events.off('postupdate', follow))
  }

  const plate = (up: boolean): Promise<void> => {
    const patch = decor.upper
    if (!patch) return Promise.resolve()
    return new Promise((done) => {
      setTimeout(done, PLATE_MS + 1500) // au cas où l'image n'arrive jamais
      build(patch, () => {
        const quiet = humming(scene, JOHTO_MECA_SE.lift)
        void during(scene, PLATE_MS, (t) => level(patch, up ? t / PLATE_MS : 1 - t / PLATE_MS)).then(() => {
          quiet()
          void audio.playSe(JOHTO_MECA_SE.clunk)
          done()
        })
      })
    })
  }

  return { rails, ride, plate }
}
