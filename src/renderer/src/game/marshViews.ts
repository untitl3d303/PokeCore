// Ce qu'on regarde par-dessus la carte : jumelles (Grand Marais, phare) et télé de la bibliothèque.
import type { DsLibraryTv } from '@shared/sinnohMarsh'
import { decodeCached } from './neighbors'

type Scene = import('phaser').Scene
type Item = import('phaser').GameObjects.GameObject

const TICK_MS = 1000 / 30
const DEPTH = 9500
const TV_TICKS = 90 + 150 // durée de l'émission (supposé : décompilation)
const LOOK_TICKS = 60
let seq = 0

/** Un écran de console (256 x 192) posé au milieu de la vue, sur fond noir. */
class Screen {
  private items: Item[] = []
  private keys: string[] = []
  readonly s: number
  readonly left: number
  readonly top: number

  constructor(private scene: Scene) {
    const v = scene.cameras.main.worldView
    this.s = Math.min(v.width / 256, v.height / 192)
    this.left = v.centerX - 128 * this.s
    this.top = v.centerY - 96 * this.s
    this.items.push(scene.add.rectangle(v.centerX, v.centerY, v.width + 64, v.height + 64, 0x000000).setDepth(DEPTH))
  }

  async texture(png: string): Promise<string> {
    const img = await decodeCached(png)
    const key = `marsh-view-${seq++}`
    this.scene.textures.addImage(key, img)
    this.keys.push(key)
    return key
  }

  add(item: Item & { setDepth(d: number): unknown }): void {
    item.setDepth(DEPTH + this.items.length)
    this.items.push(item)
  }

  close(): void {
    for (const i of this.items) i.destroy()
    for (const k of this.keys) this.scene.textures.remove(k)
  }
}

const wait = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms))

/** Attend un bouton, ou `ms` au plus. */
function press(ms: number): Promise<void> {
  return new Promise((done) => {
    const end = (): void => {
      clearTimeout(timer)
      window.removeEventListener('keydown', key)
      window.removeEventListener('pointerdown', end)
      done()
    }
    const key = (e: KeyboardEvent): void => { if (!e.repeat) end() }
    const timer = setTimeout(end, ms)
    // pas tout de suite : la touche qui a fermé le message ne doit pas compter
    setTimeout(() => { window.addEventListener('keydown', key); window.addEventListener('pointerdown', end) }, 250)
  })
}

/** Un coin de carte vu aux jumelles, avec la créature aperçue (image de la ROM) au milieu. */
export async function showSight(scene: Scene, map: { pngBase64: string; topPngBase64?: string | null }, x: number, y: number, mon: string | null, ms: number): Promise<void> {
  const screen = new Screen(scene)
  const { s } = screen
  const [cx, cy] = [x * 16 + 8 - 128, y * 16 + 8 - 96]
  for (const png of [map.pngBase64, map.topPngBase64]) {
    if (!png) continue
    const img = scene.add.image(screen.left - cx * s, screen.top - cy * s, await screen.texture(png)).setOrigin(0).setScale(s)
    const w = img.width
    const h = img.height
    img.setCrop(Math.max(0, cx), Math.max(0, cy), Math.min(w, cx + 256) - Math.max(0, cx), Math.min(h, cy + 192) - Math.max(0, cy))
    screen.add(img)
  }
  if (mon) screen.add(scene.add.image(screen.left + 128 * s, screen.top + 96 * s, await screen.texture(mon.replace(/^data:image\/png;base64,/, ''))).setScale(s))
  await press(ms)
  screen.close()
}

export const SIGHT_MS = LOOK_TICKS * TICK_MS

export async function showLibraryTv(scene: Scene, tv: DsLibraryTv): Promise<void> {
  const screen = new Screen(scene)
  const { s, left, top } = screen
  const back = await screen.texture(tv.back)
  const lines = await screen.texture(tv.lines)
  const frame = await screen.texture(tv.frame)
  screen.add(scene.add.image(left, top, back).setOrigin(0).setScale(s))
  const scan = scene.add.tileSprite(left, top, 256, 192, lines).setOrigin(0).setScale(s).setAlpha(4 / 16)
  screen.add(scan)
  screen.add(scene.add.image(left, top, frame).setOrigin(0).setScale(s))
  let pos = 0
  const move = setInterval(() => { pos += 4; scan.tilePositionY = pos >> 4 }, TICK_MS)
  await wait(TV_TICKS * TICK_MS)
  clearInterval(move)
  screen.close()
}

/** Une page de la ROM (diplôme) au milieu de la vue, sur fond noir, jusqu'à un bouton. */
export async function showPage(scene: Scene, png: string, width: number, height: number): Promise<void> {
  const screen = new Screen(scene)
  const key = await screen.texture(png)
  const v = scene.cameras.main.worldView
  screen.add(scene.add.image(v.centerX, v.centerY, key).setScale(Math.min(v.width / width, v.height / height)))
  await press(600000)
  screen.close()
}

/** Une page changeante de la ROM, gardée à l'écran pendant que des menus jouent par-dessus. */
export function livePage(scene: Scene): { show: (png: string) => Promise<void>; close: () => void } {
  const screen = new Screen(scene)
  return {
    show: async (png) => {
      const key = await screen.texture(png)
      const v = scene.cameras.main.worldView
      screen.add(scene.add.image(v.centerX, v.centerY, key).setScale(Math.min(v.width / 256, v.height / 192)))
    },
    close: () => screen.close()
  }
}
