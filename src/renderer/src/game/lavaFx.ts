// Geysers et trous de l'arène de Vermilava (Émeraude) : planches de la ROM (nuage de cendre, jaillissement) posées en sprites
// Phaser, déroulé image par image dans shared/lavaFx. Tout échec (image absente, erreur) rend la main tout de suite :
// le changement de carte qui suit ne dépend jamais de cet effet.
import Phaser from 'phaser'
import { LAVA_MAX_FRAMES, animFrame, geyserState, holeState, type LavaFxMeta, type LavaSheet, type LavaState } from '@shared/lavaFx'

export interface LavaFxData {
  meta: LavaFxMeta
  puff: string // data URL
  launch: string
}

const FRAME_MS = 1000 / 60
const KEYS = { puff: 'lavafx-puff', launch: 'lavafx-launch' } as const

const loadImage = (url: string): Promise<HTMLImageElement> =>
  new Promise((res, rej) => {
    const i = new Image()
    i.onload = () => res(i)
    i.onerror = () => rej(new Error('image'))
    i.src = url
  })

let cached: Promise<LavaFxData | null> | null = null
// Données lues une fois (null = absentes d'un vieux cache : passage simple).
export function lavaFxData(): Promise<LavaFxData | null> {
  cached ??= window.api.getLavaFx().catch(() => null)
  return cached
}

async function ensureTextures(scene: Phaser.Scene, d: LavaFxData): Promise<boolean> {
  for (const [name, sheet, url] of [['puff', d.meta.puff, d.puff], ['launch', d.meta.launch, d.launch]] as [keyof typeof KEYS, LavaSheet, string][]) {
    if (scene.textures.exists(KEYS[name])) continue
    const img = await loadImage(url)
    const tex = scene.textures.addImage(KEYS[name], img)
    if (!tex) return false
    for (let i = 0; i < sheet.frames; i++) tex.add(i, 0, i * 16, 0, 16, 16)
  }
  return true
}

export interface LavaHooks {
  x: number // centre de la case (pixels du monde)
  y: number
  depth: number
  playerDy: (dy: number) => void
  hide: (hidden: boolean) => void
  stamp: (frame: number) => void // piétinement : numéro d'image depuis le début
  pan: (y: number) => void
  se: (name: 'lavaFall' | 'explosion') => void
  reach: number // hauteur à franchir pour sortir de l'écran (geyser)
}

function run(scene: Phaser.Scene, d: LavaFxData, kind: 'geyser' | 'hole', h: LavaHooks): Promise<void> {
  return new Promise<void>((resolve) => {
    const sheetKey = kind === 'geyser' ? KEYS.launch : KEYS.puff
    const sprite = scene.add.sprite(h.x, h.y, sheetKey, 0).setDepth(h.depth).setVisible(false)
    let t = 0
    let acc = 0
    let announced = false
    let ended = false
    const end = (): void => {
      if (ended) return
      ended = true
      scene.events.off('update', tick)
      sprite.destroy()
      h.pan(0)
      resolve()
    }
    const apply = (s: LavaState): void => {
      h.pan(s.camY)
      h.playerDy(s.playerDy)
      h.hide(s.playerHidden)
      if (s.stamp) {
        h.stamp(t)
        if (t % 8 === 0) h.se('lavaFall')
      }
      if (s.fx === null) sprite.setVisible(false)
      else sprite.setFrame(s.fx).setVisible(true)
      if (kind === 'geyser' && s.fx !== null && !announced) {
        announced = true
        h.se('explosion')
      }
    }
    const tick = (_time: number, delta: number): void => {
      try {
        acc += delta
        while (acc >= FRAME_MS && !ended) {
          acc -= FRAME_MS
          const s = kind === 'geyser' ? geyserState(d.meta, t, h.reach) : holeState(d.meta, t)
          apply(s)
          t++
          if (s.done || t > LAVA_MAX_FRAMES || !scene.sys.isActive()) end()
        }
      } catch {
        end()
      }
    }
    scene.events.on('update', tick)
    scene.events.once('shutdown', end)
  })
}

// Joue le départ. Rend toujours (même sans images : rien n'est joué).
export async function playLavaWarp(scene: Phaser.Scene, kind: 'geyser' | 'hole', hooks: LavaHooks): Promise<void> {
  try {
    const d = await lavaFxData()
    if (!d || !(await ensureTextures(scene, d))) return
    await run(scene, d, kind, hooks)
  } catch {
    hooks.pan(0)
  }
}

// Arrivée en haut du geyser : un nuage couvre le joueur, qui reparaît à la 3e image (sprite détruit à la fin).
export async function playLavaPopOut(scene: Phaser.Scene, x: number, y: number, depth: number, hide: (hidden: boolean) => void): Promise<void> {
  try {
    const d = await lavaFxData()
    if (!d || !(await ensureTextures(scene, d))) return
    const sprite = scene.add.sprite(x, y, KEYS.puff, 0).setDepth(depth)
    hide(true)
    await new Promise<void>((resolve) => {
      let t = 0
      let acc = 0
      const stop = (): void => {
        scene.events.off('update', tick)
        sprite.destroy()
        hide(false)
        resolve()
      }
      const tick = (_time: number, delta: number): void => {
        acc += delta
        while (acc >= FRAME_MS) {
          acc -= FRAME_MS
          const f = animFrame(d.meta.puff, t)
          if (f === null || t > LAVA_MAX_FRAMES || !scene.sys.isActive()) return stop()
          sprite.setFrame(f)
          hide(t < (d.meta.puff.anim[0]?.wait ?? 6) * 2)
          t++
        }
      }
      scene.events.on('update', tick)
      scene.events.once('shutdown', stop)
    })
  } catch {
    hide(false)
  }
}
