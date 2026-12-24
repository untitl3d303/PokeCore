// Arrivée de Lugia : ses yeux qui luisent au loin, puis la grande vague. Images tirées de la ROM ; si elles manquent,
// l'appelant garde une forme simple, et le joueur retrouve toujours la main.
import { JOHTO_EYES_SE } from '@shared/johtoSongs'
import type { LegendArt } from '@shared/johtoScenes'
import { audio } from '../audio'
import type MapScene from './MapScene'
import { romImage } from './johtoDecor'

const ASK_MS = 4000
const EYES_MS = 2000
const WAVES_MAX_MS = 60000 // filet : si le script ne coupe jamais la vague

const within = <T>(work: Promise<T>, ms: number): Promise<T | null> =>
  Promise.race([work.catch(() => null), new Promise<null>((done) => setTimeout(() => done(null), ms))])

/** Charge les images dans la scène ; null si elles n'arrivent pas à temps. */
async function load(scene: MapScene, kind: 'eyes' | 'waves'): Promise<{ art: LegendArt; keys: string[] } | null> {
  const art = await within(window.api.johtoScene({ kind }), ASK_MS)
  if (!art?.frames.length || !scene.sys.isActive()) return null
  const keys = await within(Promise.all(art.frames.map((f) => new Promise<string>((done) => romImage(scene, f, done)))), ASK_MS)
  return keys && scene.sys.isActive() ? { art, keys } : null
}

/** Les yeux dans la nuit, en haut de la vue. Faux = pas d'image. */
export async function playLugiaEyes(scene: MapScene): Promise<boolean> {
  const got = await load(scene, 'eyes')
  if (!got) return false
  const view = scene.cameras.main.worldView
  const shade = scene.add.rectangle(view.x - 64, view.y - 64, view.width + 128, view.height + 128, 0x04101c, 0.6).setOrigin(0, 0).setDepth(199)
  const eyes = scene.add.image(view.centerX, view.y + view.height * 0.32, got.keys[0]).setDepth(200).setAlpha(0)
  void audio.playSe(JOHTO_EYES_SE)
  const start = performance.now()
  const tick = (): void => {
    const t = Math.min(EYES_MS, performance.now() - start)
    eyes.setTexture(got.keys[Math.min(got.keys.length - 1, Math.floor(t / got.art.frameMs))])
    eyes.setAlpha(Math.min(1, t / 300, (EYES_MS - t) / 300))
  }
  scene.events.on('update', tick)
  await new Promise((done) => setTimeout(done, EYES_MS))
  scene.events.off('update', tick)
  eyes.destroy()
  shade.destroy()
  return true
}

const waves = new WeakMap<MapScene, { stop?: () => void }>()
export const lugiaArriving = (scene: MapScene): boolean => waves.has(scene)

export function stopLugiaWaves(scene: MapScene): void {
  waves.get(scene)?.stop?.()
  waves.delete(scene)
}

/** La vague autour du héros, jusqu'à `stopLugiaWaves`. Faux = pas d'image. */
export async function startLugiaWaves(scene: MapScene, x: number, y: number): Promise<boolean> {
  stopLugiaWaves(scene)
  const wave: { stop?: () => void } = {}
  waves.set(scene, wave)
  const got = await load(scene, 'waves')
  if (waves.get(scene) !== wave) return true // déjà coupée
  if (!got) return false
  const image = scene.add.image(x + got.art.x, y + got.art.y, got.keys[0]).setOrigin(0, 0).setDepth(190).setAlpha(0)
  const start = performance.now()
  const tick = (): void => {
    const t = performance.now() - start
    image.setTexture(got.keys[Math.floor(t / got.art.frameMs) % got.keys.length]).setAlpha(Math.min(0.9, t / 600))
  }
  const end = setTimeout(() => stopLugiaWaves(scene), WAVES_MAX_MS)
  wave.stop = () => {
    clearTimeout(end)
    scene.events.off('update', tick)
    scene.events.off('shutdown', wave.stop)
    image.destroy()
  }
  scene.events.on('update', tick)
  scene.events.once('shutdown', wave.stop)
  return true
}
