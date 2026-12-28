// Écran de fouille et éclats du radar, posés dans la carte (images de la ROM). Souris, clavier et manette.
import { DIG_H, DIG_W, type DigFrame, type DigStart, type DigStep, type UnderRadar } from '@shared/sinnohUnderDig'
import { audio } from '../audio'
import { isBackKey } from './controls'
import { isConfirmKey, menuDirection } from './menuNav'
import { decodeCached } from './neighbors'

type Scene = import('phaser').Scene
type Image = import('phaser').GameObjects.Image

const DEPTH = 9500
const STEP = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] } as const
let seq = 0

const wait = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms))

/** Textures créées à la demande, rendues à la fermeture. */
function textures(scene: Scene): { key: (png: string) => Promise<string>; free: () => void } {
  const made = new Map<string, string>()
  return {
    async key(png) {
      let k = made.get(png)
      if (k) return k
      const img = await decodeCached(png.replace(/^data:image\/png;base64,/, ''))
      k = `under-dig-${seq++}`
      scene.textures.addImage(k, img)
      made.set(png, k)
      return k
    },
    free: () => made.forEach((k) => scene.textures.remove(k))
  }
}

async function animate(scene: Scene, tex: ReturnType<typeof textures>, frames: DigFrame[], x: number, y: number, add: (i: Image) => void): Promise<void> {
  let img: Image | null = null
  for (const f of frames) {
    const key = await tex.key(f.png)
    if (!scene.sys.isActive()) return
    if (img) img.setTexture(key).setPosition(x + f.x, y + f.y)
    else add((img = scene.add.image(x + f.x, y + f.y, key).setOrigin(0)))
    await wait(f.ms)
  }
  img?.destroy()
}

/** Image d'une sphère devant le joueur ; rend de quoi l'enlever. */
export async function showSphere(scene: Scene, png: string): Promise<() => void> {
  const tex = textures(scene)
  const v = scene.cameras.main.worldView
  const img = scene.add.image(v.centerX, v.centerY - 24, await tex.key(png)).setDepth(DEPTH)
  return () => {
    img.destroy()
    tex.free()
  }
}

/** Éclats sur les points à fouiller du bloc, deux secondes à peine. */
export async function playRadar(scene: Scene, radar: UnderRadar): Promise<void> {
  const tex = textures(scene)
  void audio.playSe(radar.sound)
  try {
    await Promise.all(radar.spots.map((s) => animate(scene, tex, radar.sparkle, s.x * 16 + 8, s.y * 16 + 8, (i) => i.setDepth(DEPTH))))
  } finally {
    tex.free()
  }
}

/** La fouille jusqu'à la fin du mur ; rend les phrases à dire et `close` qui enlève l'écran. */
export async function playDig(scene: Scene, start: DigStart, strike: (x: number, y: number, hammer: boolean) => Promise<DigStep | null>): Promise<{ messages: string[]; close: () => void }> {
  const tex = textures(scene)
  const { art } = start
  const v = scene.cameras.main.worldView
  const s = Math.min(v.width / 256, v.height / 192)
  const [left, top] = [v.centerX - 128 * s, v.centerY - 96 * s]
  const shade = scene.add.rectangle(v.centerX, v.centerY, v.width + 64, v.height + 64, 0x000000).setDepth(DEPTH)
  const box = scene.add.container(left, top).setScale(s).setDepth(DEPTH + 1)
  const close = (): void => {
    shade.destroy()
    box.destroy()
    tex.free()
  }
  const image = async (png: string, x: number, y: number): Promise<Image> => {
    const img = scene.add.image(x, y, await tex.key(png)).setOrigin(0)
    box.add(img)
    return img
  }
  try {
    await image(art.back, 0, 0)
    for (const item of start.items) await image(item.png, item.x, item.y)
    const keys = await Promise.all(art.dirt.map((p) => tex.key(p)))
    const soil = start.dirt.map((level, c) => {
      const img = scene.add.image((c % DIG_W) * 16, 32 + Math.floor(c / DIG_W) * 16, keys[level]).setOrigin(0)
      box.add(img)
      return img
    })
    const crack = await image(art.crack, 0, 0)
    const end = await image(art.crackEnd[0].png, 0, 0)
    const hammerKeys = await Promise.all(art.buttons.hammer.map((p) => tex.key(p)))
    const pickKeys = await Promise.all(art.buttons.pick.map((p) => tex.key(p)))
    const hammerButton = await image(art.buttons.hammer[0], 208, 48)
    const pickButton = await image(art.buttons.pick[1], 208, 120)
    const cursor = scene.add.rectangle(0, 0, 16, 16).setOrigin(0).setStrokeStyle(1, 0xffffff).setVisible(false)
    box.add(cursor)

    let hammer = false
    let at = { x: 6, y: 5 }
    let busy = false
    const crackTo = (wall: number): void => {
      const rounded = Math.floor(wall / 4) * 4
      const length = Math.max(0, Math.floor((208 - (rounded + 8)) / 8))
      const x0 = (26 - length) * 8
      crack.setCrop(x0, 0, 208 - x0, 32).setVisible(length > 0)
      const frame = art.crackEnd[Math.max(0, Math.min(art.crackEnd.length - 1, 6 - (rounded % 24) / 4))]
      void tex.key(frame.png).then((k) => end.active && end.setTexture(k).setPosition(rounded + 16 + frame.x, 16 + frame.y))
    }
    const choose = (on: boolean): void => {
      if (hammer === on) return
      hammer = on
      hammerButton.setTexture(hammerKeys[on ? 1 : 0])
      pickButton.setTexture(pickKeys[on ? 0 : 1])
      audio.se('select')
    }
    const play = (n: number, x: number, y: number): void => void animate(scene, tex, art.anims[n] ?? [], x, y, (i) => box.add(i))
    crackTo(start.wall)

    const messages = await new Promise<string[]>((done) => {
      const stop = (result: string[]): void => {
        window.removeEventListener('keydown', key, true)
        scene.input.off('pointerdown', click)
        done(result)
      }
      const dig = async (): Promise<void> => {
        if (busy) return
        busy = true
        const res = await strike(at.x, at.y, hammer).catch(() => null)
        if (!res) return stop([]) // partie perdue : on referme, rien ne reste bloqué
        const [px, py] = [at.x * 16 + 8, 32 + at.y * 16 + 8]
        void audio.playSe(res.rock ? art.sounds.rock : hammer ? art.sounds.hammer : art.sounds.pick)
        play(hammer ? 1 : 0, px, py)
        play(res.rock ? 2 : hammer ? 4 : 3, px, py)
        if (res.item) {
          play(5, px, py)
          setTimeout(() => void audio.playSe(art.sounds.found), 250)
        }
        res.dirt.forEach((level, c) => soil[c].setTexture(keys[level]))
        crackTo(res.wall)
        const shake = Math.round((196 - res.wall) / 50) + 1
        for (let i = 0; i < 4; i++) {
          box.setPosition(left + (i % 2 ? -shake : shake) * s, top)
          await wait(33)
        }
        box.setPosition(left, top)
        for (const k of res.shine) {
          void audio.playSe(art.sounds.shine)
          const item = start.items[k]
          play(8, item.x + 8, item.y + 8)
        }
        if (res.end) {
          await wait(800)
          void audio.playSe(res.end === 'all' ? art.sounds.done : art.sounds.collapse)
          return stop(res.messages)
        }
        busy = false
      }
      const key = (e: KeyboardEvent): void => {
        const dir = menuDirection(e.keyCode)
        const confirm = isConfirmKey(e.keyCode)
        const back = isBackKey(e)
        if (!dir && !confirm && !back) return
        e.preventDefault()
        e.stopImmediatePropagation() // le menu du jeu ne doit pas s'ouvrir par-dessus
        if (busy) return
        if (dir) {
          at = { x: Math.max(0, Math.min(DIG_W - 1, at.x + STEP[dir][0])), y: Math.max(0, Math.min(DIG_H - 1, at.y + STEP[dir][1])) }
          cursor.setPosition(at.x * 16, 32 + at.y * 16).setVisible(true)
        } else if (e.repeat) return
        else if (back) choose(!hammer)
        else void dig()
      }
      const click = (p: { worldX: number; worldY: number }): void => {
        const [x, y] = [(p.worldX - left) / s, (p.worldY - top) / s]
        if (busy) return
        if (x >= 208) {
          if (y > 43 && y < 110) choose(true)
          else if (y > 114 && y < 174) choose(false)
          return
        }
        if (x < 0 || y < 32 || y >= 192) return
        at = { x: Math.floor(x / 16), y: Math.floor((y - 32) / 16) }
        cursor.setVisible(false)
        void dig()
      }
      // pas tout de suite : la touche qui a répondu « Oui » ne doit pas donner un coup
      setTimeout(() => {
        window.addEventListener('keydown', key, true)
        scene.input.on('pointerdown', click)
      }, 300)
    })
    return { messages, close }
  } catch (e) {
    close()
    throw e
  }
}
