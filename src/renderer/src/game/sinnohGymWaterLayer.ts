// Verchamps dans la scène de carte : l'eau redessinée à chaque hauteur et qui défile toute seule, et le décor qui passe devant les personnages.
import { flowPixels, frontDepth, paintFlow, paintWater, type Pixels } from '@shared/sinnohGymWater'
import type { GymPiece, GymRelief } from '@shared/sinnohGymArt'
import type { ViewScene } from './sinnohGymView'

const WATER_DEPTH = 0.01 // sur les boutons, sous les personnages
const FPS = 30 // cadence du jeu d'origine

let seq = 0

const load = (png: string): Promise<HTMLImageElement> =>
  new Promise((done, fail) => {
    const image = new Image()
    image.onload = () => done(image)
    image.onerror = () => fail(new Error('image illisible'))
    image.src = `data:image/png;base64,${png}`
  })

function pixels(image: HTMLImageElement): Pixels {
  const cv = document.createElement('canvas')
  ;[cv.width, cv.height] = [image.width, image.height]
  const ctx = cv.getContext('2d')!
  ctx.drawImage(image, 0, 0)
  return { data: ctx.getImageData(0, 0, cv.width, cv.height).data, w: cv.width, h: cv.height }
}

export class GymWaterLayer {
  private alive = true
  private keys: string[] = []
  private heights: Pixels | null = null
  private image: Pixels | null = null
  private canvas: import('phaser').Textures.CanvasTexture | null = null
  private out: ImageData | null = null
  private fronts: import('phaser').GameObjects.Image[][] = []
  private painted = -1
  private flow: { map: Pixels; tile: Pixels; shifts: [number, number][] } | null = null
  private moving: number[] = [] // pixels de l'eau visible
  private tick = 0
  private shown = ''

  constructor(private scene: ViewScene, private relief: GymRelief, private piece: GymPiece, private water: number, private level: number) {
    const update = (_: number, delta: number): void => {
      this.tick += (delta * FPS) / 1000
      this.run()
    }
    scene.events.on('update', update)
    scene.events.once('shutdown', () => {
      this.alive = false
      scene.events.off('update', update)
      for (const key of this.keys) scene.textures.remove(key)
    })
    this.start().catch((e) => console.error('[arène] eau de Verchamps', e))
  }

  private async start(): Promise<void> {
    const { relief, scene } = this
    const { flow } = relief
    const [heights, water, map, tile, ...fronts] = await Promise.all([load(relief.heights), load(this.piece.png), flow ? load(flow.map) : null, flow ? load(flow.tile) : null, ...relief.fronts.map((f) => (f.png ? load(f.png) : null))])
    if (!this.alive) return
    this.heights = pixels(heights)
    this.image = pixels(water)
    if (flow && map && tile) this.flow = { map: pixels(map), tile: pixels(tile), shifts: flow.shifts }
    const id = `gymwater${seq++}`
    this.canvas = scene.textures.createCanvas(id, relief.w, relief.h)
    this.out = new ImageData(relief.w, relief.h)
    this.keys.push(id)
    scene.add.image(relief.x, relief.y, id).setOrigin(0, 0).setDepth(WATER_DEPTH)
    fronts.forEach((image, level) => {
      this.fronts[level] = []
      const texture = image && scene.textures.addImage(`${id}-${level}`, image)
      if (!texture) return
      this.keys.push(`${id}-${level}`)
      relief.fronts[level].bands.forEach((b, i) => {
        texture.add(i + 1, 0, 0, b.at, b.w, b.h)
        this.fronts[level].push(scene.add.image(b.x, b.y, `${id}-${level}`, i + 1).setOrigin(0, 0).setDepth(frontDepth(b.row)))
      })
    })
    this.draw()
  }

  /** Hauteur de l'eau (0 à 64) ; `level` : niveau dont le décor de devant est montré. */
  set(water: number, level: number): void {
    this.water = water
    this.level = level
    this.draw()
  }

  private draw(): void {
    if (!this.canvas || !this.out || !this.heights || !this.image) return
    this.fronts.forEach((list, level) => list.forEach((img) => img.setVisible(level === this.level)))
    const water = Math.round(this.water)
    if (water === this.painted) return
    this.painted = water
    paintWater(this.out.data, this.relief, this.heights, this.piece, this.image, water)
    if (this.flow) this.moving = flowPixels(this.relief, this.heights, this.piece, this.flow.map, water)
    this.shown = ''
    if (this.flow) this.run()
    else this.show()
  }

  // l'eau glisse point par point : rien à repeindre tant qu'elle n'a pas bougé d'un point entier
  private run(): void {
    if (!this.flow || !this.out || this.painted < 0) return
    const shift = this.flow.shifts[Math.floor(this.tick) % this.flow.shifts.length]
    if (this.shown === String(shift)) return
    this.shown = String(shift)
    paintFlow(this.out.data, this.moving, this.flow.tile, shift)
    this.show()
  }

  private show(): void {
    if (!this.canvas || !this.out) return
    this.canvas.context.putImageData(this.out, 0, 0)
    this.canvas.refresh()
  }
}
