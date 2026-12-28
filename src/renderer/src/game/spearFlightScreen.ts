// Colonnes Lances à l'écran, sur la carte : la Chaîne Rouge autour d'Hélio, puis les trois gardiens qui volent jusqu'au
// portail. Images de la ROM, 30 par seconde. L'effet a toujours une fin et ne laisse rien derrière lui.
import { PLAYER_ID } from '@shared/frontierDome'
import { FLIGHT_HEIGHT, SpearFlight, type SpearFxData, type SpearFxImg } from '@shared/spearFlight'
import { SpearChain } from '@shared/spearFlightChain'
import type Phaser from 'phaser'
import { audio } from '../audio'
import { liftOf } from './liftSprite'
import type MapScene from './MapScene'

const TILE = 16
const LIFT = 0.6 // comme le rendu des cartes (gen4Heights) : une hauteur remonte l'image
const TICK = 1000 / 30
const MAX_MS = 60000
const TOP = 1e6
const CYRUS = 1 // objets des cartes (numéros locaux) : Hélio au sommet, puis Cynthia et Créfollet dans la salle déformée
const CYNTHIA = 0
const MESPRIT = 1

let running: Promise<void> = Promise.resolve()
let stop: (() => void) | null = null

export const spearFxDone = (): Promise<void> => running

async function decode(png: string): Promise<HTMLImageElement> {
  const img = new Image()
  img.src = `data:image/png;base64,${png}`
  await img.decode()
  return img
}

interface Stage {
  add: (png: HTMLImageElement | HTMLCanvasElement) => string // texture de la scène, retirée à la fin
  own: <T extends Phaser.GameObjects.GameObject>(o: T) => T // détruit à la fin
  view: () => { x: number; y: number; w: number; h: number; k: number } // l'écran entier, pour un objet fixe
}

interface Effect { step: () => boolean; end: () => void }

async function chain(scene: MapScene, data: Extract<SpearFxData, { fx: 'chain' }>, stage: Stage): Promise<Effect> {
  const [frames, glow] = await Promise.all([Promise.all(data.frames.map((f) => decode(f.png))), data.glow ? decode(data.glow) : null])
  const keys = frames.map((f) => stage.add(f))
  const boss = scene.spriteOf(CYRUS)
  const model = boss && keys.length ? stage.own(scene.add.image(boss.x, boss.y - TILE / 2 - liftOf(boss), keys[0]).setDepth(boss.depth + 0.0001).setVisible(false)) : null
  let shade: Phaser.GameObjects.Image | null = null
  let light: Phaser.GameObjects.Image | null = null
  if (glow) {
    // mélange de la console : décor x poids + calque x poids, seulement là où le calque est peint
    const black = document.createElement('canvas')
    ;[black.width, black.height] = [glow.width, glow.height]
    const pen = black.getContext('2d')!
    pen.drawImage(glow, 0, 0)
    pen.globalCompositeOperation = 'source-in'
    pen.fillRect(0, 0, black.width, black.height)
    shade = stage.own(scene.add.image(0, 0, stage.add(black)).setScrollFactor(0).setDepth(TOP).setAlpha(0))
    light = stage.own(scene.add.image(0, 0, stage.add(glow)).setScrollFactor(0).setDepth(TOP + 1).setAlpha(0).setBlendMode('ADD'))
  }
  const run = new SpearChain(data.frames.length)
  return {
    step: () => {
      const more = run.tick()
      if (model) {
        const at: SpearFxImg | undefined = data.frames[run.frame]
        model.setVisible(!!at)
        if (at) model.setTexture(keys[run.frame]).setOrigin(at.ax / model.width, at.ay / model.height)
      }
      const v = stage.view()
      shade?.setPosition(v.x, v.y).setScale(v.k).setAlpha(1 - Math.min(16, run.field) / 16)
      light?.setPosition(v.x, v.y).setScale(v.k).setAlpha(Math.min(16, run.glow) / 16)
      return more
    },
    end: () => {}
  }
}

async function flight(scene: MapScene, data: Extract<SpearFxData, { fx: 'flight' }>, origin: { x: number; z: number }, stage: Stage): Promise<Effect> {
  const keys = await Promise.all(data.guardians.map((g) => Promise.all(g.map(async (f) => stage.add(await decode(f.png))))))
  const model = stage.own(scene.add.image(0, 0, keys[0][0]).setDepth(TOP - 1).setVisible(false))
  const flash = stage.own(scene.add.rectangle(0, 0, 1, 1, 0xffffff).setScrollFactor(0).setDepth(TOP + 2).setAlpha(0))
  const run = new SpearFlight()
  let person = false
  return {
    step: () => {
      const more = run.tick()
      for (const e of run.take()) {
        if (e.kind === 'se') void audio.playSe(e.id)
        else if (e.kind === 'cry') void audio.playCry(e.id)
        else scene.turnObject(e.who === 'player' ? PLAYER_ID : CYNTHIA, e.way)
      }
      const list = data.guardians[run.guardian] ?? []
      const n = list.length ? run.anim % list.length : 0
      const at: SpearFxImg | undefined = list[n]
      model.setVisible(run.visible && !!at)
      if (at) {
        model.setTexture(keys[run.guardian][n]).setOrigin(at.ax / model.width, at.ay / model.height)
        model.setPosition(run.x - origin.x * TILE, run.z - origin.z * TILE - LIFT * FLIGHT_HEIGHT)
      }
      if (run.person !== person) scene.showObject(MESPRIT, (person = run.person))
      const v = stage.view()
      flash.setPosition(v.x, v.y).setDisplaySize(v.w, v.h).setAlpha(run.white / 16)
      return more
    },
    end: () => {
      if (person) scene.showObject(MESPRIT, false)
    }
  }
}

/** Charge les images puis lance l'effet ; rend la main dès qu'il tourne (`spearFxDone` attend sa fin). */
export async function startSpearFx(scene: MapScene, data: SpearFxData, origin: { x: number; z: number }): Promise<void> {
  stop?.()
  const keys: string[] = []
  const objects: Phaser.GameObjects.GameObject[] = []
  const stage: Stage = {
    add: (img) => {
      const key = `spear-fx-${keys.length}`
      if (scene.textures.exists(key)) scene.textures.remove(key)
      if (img instanceof HTMLCanvasElement) scene.textures.addCanvas(key, img)
      else scene.textures.addImage(key, img)
      keys.push(key)
      return key
    },
    own: (o) => (objects.push(o), o),
    view: () => {
      const cam = scene.cameras.main
      return { x: cam.width / 2, y: cam.height / 2, w: cam.width / cam.zoom + 2, h: cam.height / cam.zoom + 2, k: Math.max(cam.width / 256, cam.height / 192) / cam.zoom }
    }
  }
  const clear = (): void => {
    for (const o of objects.splice(0)) o.destroy()
    for (const key of keys.splice(0)) if (scene.textures.exists(key)) scene.textures.remove(key)
  }
  let effect: Effect
  try {
    effect = data.fx === 'chain' ? await chain(scene, data, stage) : await flight(scene, data, origin, stage)
    if (!scene.sys.isActive()) return clear()
  } catch (e) {
    clear()
    throw e
  }
  running = new Promise((done) => {
    const from = performance.now()
    let played = 0
    let over = false
    const end = (): void => {
      if (over) return
      over = true
      clearInterval(timer)
      stop = null
      try {
        if (scene.sys.isActive()) effect.end()
        clear()
      } catch (e) {
        console.error('[Colonnes Lances]', e)
      }
      done()
    }
    const timer = setInterval(() => {
      try {
        const now = performance.now() - from
        if (now > MAX_MS || !scene.sys.isActive()) return end()
        for (let n = 0; n < 8 && played * TICK < now; n++, played++) if (!effect.step()) return end()
      } catch (e) {
        console.error('[Colonnes Lances]', e)
        end()
      }
    }, TICK)
    stop = end
  })
}
