// Soin dans un Centre sur DS : les Balls de l'équipe apparaissent une à une sur la machine, puis clignotent avec la
// mélodie pendant que l'écran s'allume, puis la machine les rend. Images de la ROM ; rend la main au bout d'un temps fixe.
import { DS_TICK_MS, type DsHealArt, type DsHealSheet } from '@shared/dsHeal'
import { audio, SE } from '../audio'
import type MapScene from './MapScene'

const FANFARE_MS = 2800
const wait = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms))
const arts = new WeakMap<MapScene, DsHealArt>()

/** Images de la machine de la carte affichée (arrivées avec le décor animé). */
export function setDsHeal(scene: MapScene, art: DsHealArt | undefined): void {
  if (art) arts.set(scene, art)
  else arts.delete(scene)
}

export async function dsSheetTexture(scene: MapScene, key: string, s: DsHealSheet): Promise<boolean> {
  const image = new Image()
  image.src = `data:image/png;base64,${s.pngBase64}`
  await image.decode()
  if (!scene.sys.isActive()) return false
  if (scene.textures.exists(key)) scene.textures.remove(key)
  scene.textures.addSpriteSheet(key, image, { frameWidth: s.w, frameHeight: s.h })
  return true
}

/** Vue d'une planche au temps `ms` de son clignotement (la dernière ensuite). */
function viewAt(s: DsHealSheet, ms: number): number {
  let t = ms / DS_TICK_MS
  for (const [view, ticks] of s.steps) if ((t -= ticks) < 0) return view
  return s.steps[s.steps.length - 1][0]
}

export async function playDsHeal(scene: MapScene, count: number): Promise<void> {
  const art = arts.get(scene)
  if (!art) return
  if (!(await dsSheetTexture(scene, 'ds-heal-ball', art.ball))) return
  const tv = art.screen && (await dsSheetTexture(scene, 'ds-heal-screen', art.screen)) ? art.screen : null
  const shown: Phaser.GameObjects.Image[] = []
  const add = (x: number, y: number, key: string, view: number): Phaser.GameObjects.Image => {
    const img = scene.add.image(x, y, key, view).setOrigin(0, 0).setDepth(101)
    shown.push(img)
    return img
  }
  try {
    const balls: Phaser.GameObjects.Image[] = []
    for (const at of art.balls.slice(0, Math.min(Math.max(count, 1), art.balls.length))) {
      if (!scene.sys.isActive()) return
      balls.push(add(at.x, at.y, 'ds-heal-ball', art.ball.steps[0][0]))
      audio.se('ball')
      await wait(art.ballTicks * DS_TICK_MS)
    }
    if (!scene.sys.isActive()) return
    const screen = tv ? add(tv.x, tv.y, 'ds-heal-screen', tv.steps[0][0]) : null
    audio.fanfare(SE.healFanfare)
    const start = performance.now()
    for (let ms = 0; ms < FANFARE_MS && scene.sys.isActive(); ms = performance.now() - start) {
      balls.forEach((b) => b.setFrame(viewAt(art.ball, ms)))
      if (screen && tv) screen.setFrame(viewAt(tv, ms))
      await wait(DS_TICK_MS)
    }
  } finally {
    shown.forEach((s) => s.destroy())
  }
}
