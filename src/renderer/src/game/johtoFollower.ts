// Créature qui suit à Johto, côté écran : ses dessins de terrain, ses gestes commandés par les scripts et sa
// réaction quand on lui parle. Le déplacement derrière le héros reste celui de follower.ts.
import Phaser from 'phaser'
import type { Direction } from '@shared/maps'
import type { MoveAct } from '@shared/movement'
import type { PetWho } from '@shared/johtoFollower'
import { audio } from '../audio'
import { openDialog } from './dialogBus'
import { decodeCached } from './neighbors'
import { addPaddedSheet } from './paddedSheet'

const TILE = 16
export const PET_POSE_MS = 1000 / 3 // 10 images à 30 par seconde (suites de la ROM), toujours : à l'arrêt, en marche ou en course

export interface PetSkin {
  key: string
  dex: number
  big: boolean
}
export type Emote = 'smile' | 'question' | 'exclamation' | 'x' | 'doubleExclamation'
export type ShowEmote = (sprite: Phaser.GameObjects.Sprite, e: Emote) => Promise<void>

const hash = (s: string): number => [...s].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0, 7)

// Texture des 8 images prête dans le jeu de cette scène ; null sans dessin.
export async function loadPet(scene: Phaser.Scene, who: PetWho): Promise<PetSkin | null> {
  try {
    const view = await window.api.getJohtoFollower(who)
    if (!view) return null
    const { sheet, dex, big } = view
    const key = `jopet-${dex}-${hash(sheet.pngBase64)}`
    const img = await decodeCached(sheet.pngBase64)
    if (!scene.sys?.isActive()) return null
    if (!scene.textures.exists(key) && !addPaddedSheet(scene.textures, key, img, sheet.width, sheet.height)) return null
    return { key, dex, big }
  } catch (e) {
    console.error('Créature qui suit :', e)
    return null
  }
}

// Ce que les scripts déplacent : la créature, sur sa case.
export interface PetBody {
  x: number
  y: number
  dir: Direction
  held: boolean // ne suit plus tant que le joueur n'a pas refait un pas
  hidden: boolean
}

const STEP: Record<Direction, [number, number]> = { down: [0, 1], up: [0, -1], left: [-1, 0], right: [1, 0] }
const OPPOSITE: Record<Direction, Direction> = { down: 'up', up: 'down', left: 'right', right: 'left' }

export const faceBack = (facing: Direction): Direction => OPPOSITE[facing]

export async function playPetActs(
  scene: Phaser.Scene,
  body: PetBody,
  sprite: Phaser.GameObjects.Sprite,
  playerFacing: () => Direction,
  acts: MoveAct[],
  emote: ShowEmote,
  place: (side: Direction | null) => void
): Promise<void> {
  const ms = (frames: number): number => (frames * 1000) / 60
  const sleep = (t: number): Promise<void> => new Promise((done) => scene.time.delayedCall(Math.max(1, t), done))
  const slide = (tiles: number, dur: number, arc = 0): Promise<void> => {
    const [dx, dy] = STEP[body.dir]
    // un déplacement la fait sortir de sous le joueur
    if (tiles) {
      body.hidden = false
      sprite.setVisible(true)
    }
    body.x += dx * tiles
    body.y += dy * tiles
    const from = { x: sprite.x, y: sprite.y }
    const to = { x: from.x + dx * tiles * TILE, y: from.y + dy * tiles * TILE }
    return new Promise((done) => {
      scene.tweens.addCounter({
        from: 0,
        to: 1,
        duration: Math.max(1, dur),
        onUpdate: (tw) => {
          const p = tw.getValue() ?? 1
          sprite.setPosition(from.x + (to.x - from.x) * p, from.y + (to.y - from.y) * p - Math.sin(Math.PI * p) * arc)
        },
        onComplete: () => {
          sprite.setPosition(to.x, to.y)
          done()
        }
      })
    })
  }
  for (const a of acts) {
    if (!sprite.active) return
    if (a.k === 'lock') body.held = a.on // arrêt ou reprise du suivi
    else body.held = true
    if ('d' in a && a.d) body.dir = a.d
    if (a.k === 'facePlayer') body.dir = OPPOSITE[playerFacing()]
    else if (a.k === 'faceAway') body.dir = playerFacing()
    else if (a.k === 'place') place(a.side)
    else if (a.k === 'walk') await slide(1, ms(a.frames))
    else if (a.k === 'jump') await slide(a.tiles, a.frames ? ms(a.frames) : 380 * Math.max(1, a.tiles), 6)
    else if (a.k === 'jumpInPlace') await slide(0, a.frames ? ms(a.frames) : 300, 6)
    else if (a.k === 'inplace' || a.k === 'delay') await sleep(ms(a.frames))
    else if (a.k === 'emote') await emote(sprite, a.e)
    else if (a.k === 'visible') {
      body.hidden = !a.on
      // sortie de la Ball : elle grandit en apparaissant
      if (a.on) scene.tweens.add({ targets: sprite.setScale(0.1), scale: 1, duration: 220 })
      sprite.setVisible(a.on)
    }
  }
}

// Réaction : cri, bulle, puis la phrase de la ROM.
export async function petReact(uid: string, dex: number, sprite: Phaser.GameObjects.Sprite, emote: ShowEmote): Promise<void> {
  void audio.playCry(dex)
  const said = await window.api.johtoFollowerTalk(uid).catch(() => null)
  await emote(sprite, said?.emote ?? 'smile')
  if (said?.text) await new Promise<void>((done) => openDialog(said.text!, done))
}
