// Vol des jeux DS à l'écran : départ sur la carte quittée, arrivée sur la nouvelle. En panne : on change de carte, sans plus.
// Envol d'un personnage sur sa créature (Peter) : la montée du même vol.
import { departure, landing, stepAt, type DsFlightArt, type FlightFrame, type FlightImg } from '@shared/dsFlight'
import type Phaser from 'phaser'
import { audio } from '../audio'
import { loadImage } from './gameText'
import type MapScene from './MapScene'

const TICK = 1000 / 30
const TOP = 1e6
const ARRIVAL_MS = 8000
const MAX_TICKS = 600

const wait = (ms: number): Promise<void> => new Promise((done) => window.setTimeout(done, ms))
let serial = 0

/** `tick` 30 fois par seconde jusqu'à ce qu'il rende faux, que la scène s'arrête ou que le garde-fou tombe. */
function every(scene: MapScene, tick: () => boolean): Promise<void> {
  return new Promise((done) => {
    let left = MAX_TICKS
    const timer = window.setInterval(() => {
      let more = false
      try {
        more = scene.sys.isActive() && --left > 0 && tick()
      } catch (e) {
        console.error('[vol]', e)
      }
      if (more) return
      window.clearInterval(timer)
      done()
    }, TICK)
  })
}

async function play(scene: MapScene, art: DsFlightArt, frames: (reach: number) => Generator<FlightFrame>): Promise<void> {
  const keys = new Map<FlightImg, string>()
  const made: Phaser.GameObjects.Image[] = []
  try {
    for (const pic of [art.bird, ...art.hero]) {
      if (!pic.png) continue
      const img = await loadImage(pic.png)
      const key = `dsflight-${++serial}`
      scene.textures.addImage(key, img)
      keys.set(pic, key)
    }
    const view = scene.cameras.main.worldView
    const run = frames(Math.max(1, view.width / 256, view.height / 192))
    const anchor = scene.flightHero(false, true)
    if (!anchor) return
    const make = (): Phaser.GameObjects.Image => {
      const image = scene.add.image(0, 0, keys.get(art.bird) ?? '__DEFAULT').setVisible(false)
      made.push(image)
      return image
    }
    const bird = make().setDepth(TOP)
    const hero = make().setDepth(TOP + 1)
    const show = (image: Phaser.GameObjects.Image, pic: FlightImg | undefined, x: number, y: number, scale: number, turn: number): void => {
      const key = pic && keys.get(pic)
      if (!key) return void image.setVisible(false)
      image.setTexture(key)
      image.setOrigin(-pic.x / image.width, -pic.y / image.height).setPosition(anchor.x + x, anchor.y + y).setScale(scale).setAngle(turn).setVisible(true)
    }
    let anim = -1
    let since = 0
    await every(scene, () => {
      const next = run.next()
      if (next.done) return false
      const f = next.value
      if (f.bird) show(bird, art.bird, f.bird.x, f.bird.y, f.bird.scale, f.bird.turn)
      else bird.setVisible(false)
      if (f.hero) {
        since = f.hero.anim === anim ? since + 1 : 0
        anim = f.hero.anim
        const step = stepAt(art.anims[anim], since)
        show(hero, step ? art.hero[step.pose] : undefined, f.hero.x + (step?.x ?? 0), f.hero.y + (step?.y ?? 0), f.hero.scale, 0)
      } else hero.setVisible(false)
      if (f.map) scene.flightHero(true, true)
      if (f.swoosh && art.se > 0) void audio.playSe(art.se)
      return true
    })
  } finally {
    for (const image of made) image.destroy()
    for (const key of keys.values()) if (scene.textures?.exists(key)) scene.textures.remove(key)
  }
}

/** La scène de la carte d'arrivée, une fois prête ; null si elle ne vient pas. */
async function arrival(get: () => MapScene | null, old: MapScene): Promise<MapScene | null> {
  let gone = false
  for (let t = 0; t < ARRIVAL_MS; t += 16) {
    await wait(16)
    const scene = get()
    if (!scene) gone = true
    else if ((gone || scene !== old) && scene.isReady()) return scene
  }
  return null
}

/** Vol : `warp` (le changement de carte) est toujours appelé, une seule fois. */
export async function dsFly(get: () => MapScene | null, warp: () => void): Promise<void> {
  let warped = false
  const go = (): void => {
    if (warped) return
    warped = true
    warp()
  }
  let flying = false
  try {
    const art = await window.api.dsFlight()
    const scene = get()
    if (!art || !scene?.isReady()) return
    flying = true
    await play(scene, art, departure)
    if (scene.sys.isActive()) scene.cameras.main.fadeOut(200, 255, 255, 255)
    await wait(220)
    go()
    const next = await arrival(get, scene)
    if (!next) return
    next.cameras.main.fadeIn(200, 255, 255, 255)
    await play(next, art, landing)
  } catch (e) {
    console.error('[vol]', e)
  } finally {
    go()
    const scene = flying ? get() : null
    if (scene?.isReady()) {
      scene.cameras.main.resetFX()
      scene.flightHero(true, false)
    }
  }
}

/** Les personnages `ids` s'élèvent ensemble vers le haut à gauche et sortent de l'écran (le script les retire ensuite). */
export async function flyAway(scene: MapScene, ids: number[]): Promise<void> {
  const riders = ids.flatMap((id) => {
    const s = scene.spriteOf(id)
    if (!s) return []
    const copy = scene.add.image(s.x, s.y, s.texture.key, s.frame.name).setOrigin(s.originX, s.originY).setFlipX(s.flipX).setDepth(TOP)
    s.setVisible(false)
    return [copy]
  })
  if (!riders.length) return
  const se = (await window.api.dsFlight().catch(() => null))?.se ?? -1
  if (se > 0) void audio.playSe(se)
  const view = scene.cameras.main.worldView
  let delta = 0.5, gone = 0
  try {
    await every(scene, () => {
      delta = Math.min(16, delta + 1)
      gone += delta
      for (const r of riders) r.setPosition(r.x - delta * 0.7, r.y - delta * 0.7)
      return gone < view.width + view.height
    })
  } finally {
    for (const r of riders) r.destroy()
  }
}
