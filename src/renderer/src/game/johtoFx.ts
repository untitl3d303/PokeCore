// Scènes animées de Johto : secousse, personnage qui tremble, mécanismes d'arène, arrivée des oiseaux légendaires (lumière,
// ondes du grelot, feuilles ou vagues, travellings, oiseau qui se pose). La DS les joue en 3D : ici en 2D, avec des
// formes simples. Chaque effet rend la main au bout d'un temps fixe, même si la carte disparaît.
import { JOFX } from '@shared/johtoDecor'
import { JOHTO_MECA_SE } from '@shared/johtoSongs'
import { audio } from '../audio'
import type { MoveAct } from '@shared/movement'
import type MapScene from './MapScene'
import { stageOf } from './johtoDecor'
import { playDsHeal } from './dsHealFx'
import { lugiaArriving, playLugiaEyes, startLugiaWaves, stopLugiaWaves } from './johtoLegend'
import { playJohtoBoat, playJohtoTrain } from './johtoTrain'

const wait = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms))

/** Joue `step` de 0 à 1 à chaque image de la scène pendant `ms`. */
function animate(scene: MapScene, ms: number, step: (k: number) => void): Promise<void> {
  const start = performance.now()
  const tick = (): void => {
    const k = Math.min(1, (performance.now() - start) / ms)
    step(k)
    if (k === 1) scene.events.off('update', tick)
  }
  scene.events.on('update', tick)
  return wait(ms).then(() => {
    if (scene.sys.isActive()) tick()
    scene.events.off('update', tick)
  })
}

// ondes qui s'élargissent autour d'un point
function rings(scene: MapScene, x: number, y: number, color: number, size: number): void {
  const g = scene.add.graphics().setDepth(200)
  void animate(scene, 1100, (k) => {
    g.clear()
    for (const d of [0, 0.18]) {
      const r = Math.max(0, k - d)
      g.lineStyle(2, color, 1 - k).strokeEllipse(x, y, r * size, r * size * 0.6)
    }
  }).then(() => g.destroy())
}

// pluie de feuilles (ou d'écume) sur la vue, jusqu'à l'arrêt
const drifting = new WeakMap<MapScene, () => void>()
function drift(scene: MapScene, on: boolean, waves: boolean): void {
  drifting.get(scene)?.()
  drifting.delete(scene)
  if (!on) return
  const g = scene.add.graphics().setDepth(200)
  const bits = Array.from({ length: waves ? 24 : 70 }, (_, i) => ({ x: Math.random(), y: Math.random(), s: 0.5 + Math.random(), i }))
  const colors = [0xf2a23a, 0xe8622c, 0xf6d04d]
  const tick = (): void => {
    const view = scene.cameras.main.worldView
    const t = performance.now() / 1000
    g.clear()
    for (const b of bits) {
      if (waves) {
        const k = (t * 0.45 * b.s + b.y) % 1
        g.lineStyle(2, 0xe8f6ff, 0.8 * (1 - k)).strokeEllipse(view.x + b.x * view.width, view.y + b.y * view.height, 6 + 34 * k, 3 + 10 * k)
        continue
      }
      const y = view.y + ((b.y + t * 0.16 * b.s) % 1) * view.height
      const x = view.x + ((b.x + t * 0.07 + Math.sin(t * 2 * b.s + b.i) * 0.03) % 1) * view.width
      const turn = Math.abs(Math.sin(t * 3 * b.s + b.i))
      g.fillStyle(colors[b.i % 3], 0.95).fillEllipse(x, y, 2 + 4 * turn, 3)
    }
  }
  const stop = (): void => {
    scene.events.off('update', tick)
    g.destroy()
  }
  scene.events.on('update', tick)
  scene.events.once('shutdown', stop)
  drifting.set(scene, stop)
}

const walk = (tiles: number, frames: number): MoveAct[] => Array.from({ length: tiles }, () => ({ k: 'walk', d: 'up', frames: frames / tiles }))

export async function playJohtoFx(scene: MapScene, args: number[]): Promise<void> {
  const [kind, a = 0, b = 0] = args
  if (kind === JOFX.heal) return playDsHeal(scene, a)
  const stage = stageOf(scene)
  const player = stage?.sprite(255)
  const cam = scene.cameras.main
  switch (kind) {
    case JOFX.shake: {
      const ms = Math.min(2000, Math.max(250, (b * 1000) / 30))
      await Promise.race([scene.shakeScreen(ms, 0.004 * Math.max(1, a)), wait(ms + 300)])
      return
    }
    case JOFX.train:
      return playJohtoTrain(scene, a)
    case JOFX.boat:
      return playJohtoBoat(scene, a)
    case JOFX.tremble: {
      const s = stage?.sprite(a)
      if (!s) return
      const x = s.x
      return animate(scene, 500, (k) => s.setX(x + (k < 1 ? (Math.floor(k * 30) % 2) * 4 - 2 : 0))).then(() => {})
    }
    case JOFX.flash:
      cam.flash(700, 255, 250, 215, true)
      return wait(700)
    case JOFX.glimmer: // les yeux de Lugia ; à défaut d'image, deux lueurs
      if (await playLugiaEyes(scene)) return
      for (const dx of [-7, 7]) rings(scene, cam.worldView.centerX + dx, cam.worldView.y + cam.worldView.height * 0.32, 0x7fd8ff, 14)
      return wait(1100)
    case JOFX.winch:
      return stage?.winch()
    case JOFX.ride:
      return stage?.mecas?.ride(a, b)
    case JOFX.rails:
      void audio.playSe(JOHTO_MECA_SE.clunk) // le levier
      return stage?.mecas?.rails(a)
    case JOFX.plate:
      return stage?.mecas?.plate(!!a)
    case JOFX.lock:
      void audio.playSe(JOHTO_MECA_SE.gate)
      return stage?.gate?.(a, !!b)
    case JOFX.bellBegin:
      return
    case JOFX.bellEnd:
      drift(scene, false, false)
      scene.cameraRemove()
      return
    case JOFX.bellRise: {
      if (!player) return
      const g = scene.add.graphics().setDepth(200)
      const { x, y } = player
      await animate(scene, 1200, (k) => {
        g.clear().fillStyle(0xfff0a0, 0.35).fillCircle(x, y - 14 - 34 * k, 9 + 2 * Math.sin(k * 20))
        g.fillStyle(0xffd23c, 1).fillCircle(x, y - 14 - 34 * k, 4)
      })
      g.destroy()
      return
    }
    case JOFX.shimmer:
      if (player) rings(scene, player.x, player.y - 30, a ? 0xffe680 : 0xffffff, a ? 160 : 90)
      return
    case JOFX.leaves:
      return drift(scene, !!a, false)
    case JOFX.waves: // arrivée de Lugia : la vague de la ROM ; à défaut, de l'écume
      drift(scene, false, true)
      if (!a) return stopLugiaWaves(scene)
      if (player) void startLugiaWaves(scene, player.x, player.y).then((shown) => void (shown || (lugiaArriving(scene) && drift(scene, true, true))))
      return
    case JOFX.camera: // plan 1 : un cran plus haut ; les autres reviennent sur le héros
      scene.cameraRemove()
      if (a !== 1) return
      scene.cameraSpawn()
      scene.cameraMove(walk(2, 2))
      return
    case JOFX.pan: // travelling vers le ciel
      scene.cameraSpawn()
      scene.cameraMove(walk(3, 90))
      return
    case JOFX.panWait:
      await Promise.race([scene.cameraWait(), wait(4000)])
      return
    case JOFX.bird: {
      const bird = stage?.sprite(a)
      if (!bird) return
      const y = bird.y
      const feathers = !lugiaArriving(scene) // les feuilles sont pour Ho-Oh
      if (feathers) drift(scene, true, false)
      await animate(scene, 2200, (k) => {
        const e = 1 - (1 - k) * (1 - k)
        bird.setY(y - 120 * (1 - e)).setAlpha(Math.min(1, k * 3))
        bird.setScale(1, k < 1 ? 1 + 0.12 * Math.sin(k * 40) : 1) // battements
      })
      if (feathers) drift(scene, false, false)
      rings(scene, bird.x, y, 0xffffff, 120)
      return
    }
  }
}
