// Ce qui bouge dans le décor de Sinnoh (eau, fleurs, cascades, éoliennes) : une vignette par case animée, dessinées
// d'un coup (Blitter), sous les personnages ou devant eux comme le décor fixe. Seules les vignettes à l'écran (plus une
// marge) existent : en pleine mer la carte en compte des milliers.
import Phaser from 'phaser'
import { ANIM_CELL, ANIM_FIELDS, animState, type SinnohAnim } from '@shared/sinnohAnim'
import { addPaddedSheet } from './paddedSheet'

const KEY = 'sinnoh-anim'
const BELOW = 0.000005 // juste au-dessus de la carte, sous les portes et les personnages
const ABOVE = 100.001 // juste au-dessus des toits
const CHUNK = 64 // les vignettes sont rangées par pavés de 4 x 4 cases
const MARGIN = 48
const CLOCK_START = performance.now()

export function startSinnohAnim(scene: Phaser.Scene, anim: SinnohAnim): void {
  const image = new Image()
  let gone = false
  const leave = (): void => {
    gone = true
  }
  // une carte retirée n'émet que DESTROY, une scène relancée que SHUTDOWN
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, leave)
  scene.events.once(Phaser.Scenes.Events.DESTROY, leave)
  image.onload = () => {
    if (!gone) build(scene, anim, image)
  }
  image.src = `data:image/png;base64,${anim.pngBase64}`
}

const chunkKey = (cx: number, cy: number): number => (cy + 512) * 4096 + cx + 512

function build(scene: Phaser.Scene, anim: SinnohAnim, image: HTMLImageElement): void {
  if (!addPaddedSheet(scene.textures, KEY, image, ANIM_CELL, ANIM_CELL)) return
  const layers = [BELOW, ABOVE].map((depth) => scene.add.blitter(0, 0, KEY).setDepth(depth))
  const texture = scene.textures.get(KEY)
  const chunks = new Map<number, number[]>() // pavé -> débuts des vignettes dans anim.cells
  for (let i = 0; i + ANIM_FIELDS <= anim.cells.length; i += ANIM_FIELDS) {
    const k = chunkKey(Math.floor(anim.cells[i] / CHUNK), Math.floor(anim.cells[i + 1] / CHUNK))
    const list = chunks.get(k)
    if (list) list.push(i)
    else chunks.set(k, [i])
  }
  const state = anim.groups.map((steps) => animState(steps, performance.now() - CLOCK_START))
  const shown: { bob: Phaser.GameObjects.Bob; first: number }[][] = anim.groups.map(() => [])
  const seen = [1, 1, 0, 0] // pavés affichés : de (x0, y0) à (x1, y1)

  const place = (): void => {
    for (const layer of layers) layer.clear()
    for (const list of shown) list.length = 0
    for (let cy = seen[1]; cy <= seen[3]; cy++)
      for (let cx = seen[0]; cx <= seen[2]; cx++)
        for (const i of chunks.get(chunkKey(cx, cy)) ?? []) {
          const [x, y, top, group, first] = [anim.cells[i], anim.cells[i + 1], anim.cells[i + 2], anim.cells[i + 3], anim.cells[i + 4]]
          shown[group].push({ bob: layers[top].create(x, y, first + state[group]), first })
        }
  }
  const tick = (): void => {
    const view = scene.cameras.main.worldView
    if (view.width === 0) return
    const next = [Math.floor((view.x - MARGIN) / CHUNK), Math.floor((view.y - MARGIN) / CHUNK), Math.floor((view.right + MARGIN) / CHUNK), Math.floor((view.bottom + MARGIN) / CHUNK)]
    const ms = performance.now() - CLOCK_START // horloge commune : même image d'une carte à l'autre
    const moved = next.some((v, i) => v !== seen[i])
    for (let g = 0; g < anim.groups.length; g++) {
      const s = animState(anim.groups[g], ms)
      if (s === state[g]) continue
      state[g] = s
      if (!moved) for (const c of shown[g]) c.bob.setFrame(texture.get(c.first + s))
    }
    if (!moved) return
    for (let i = 0; i < 4; i++) seen[i] = next[i]
    place()
  }
  scene.events.on(Phaser.Scenes.Events.PRE_RENDER, tick)
  const off = (): void => {
    scene.events.off(Phaser.Scenes.Events.PRE_RENDER, tick)
  }
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, off)
  scene.events.once(Phaser.Scenes.Events.DESTROY, off)
}
