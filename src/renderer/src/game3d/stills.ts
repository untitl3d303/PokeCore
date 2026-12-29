// Dessine l'image fixe d'un monstre (face et dos, fond transparent) pour les écrans en 2D, à la demande du processus
// principal. Un seul moteur, sur un canevas hors de la page, gardé pour les demandes suivantes.
import { STILL7_SIZE, type StillPictures, type StillRequest } from '@shared/n3ds/still'
import { extremePoints, frame } from './dex/dexFrame'
import { Scene3DEngine } from './engine'

const RENDER = STILL7_SIZE * 4
/** angle de vue : de face, un peu de côté (le monstre regarde vers la gauche), et de dos vers la droite */
const VIEWS = { front: { yaw: 0.45, pitch: 0.1 }, back: { yaw: Math.PI + 0.45, pitch: 0.18 } }

let engine: { canvas: HTMLCanvasElement; scene: Scene3DEngine } | null = null

function ready(): { canvas: HTMLCanvasElement; scene: Scene3DEngine } {
  if (engine) return engine
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = RENDER
  const scene = new Scene3DEngine(canvas, { quality: 'enhanced', pixelRatio: 1, createWorker: null })
  scene.groundY = -1e6 // pas d'ombre au sol
  return (engine = { canvas, scene })
}

/** l'image du canevas juste après le dessin (avant qu'il soit rendu à l'écran) */
function grab(canvas: HTMLCanvasElement): ImageData {
  const c = document.createElement('canvas')
  c.width = c.height = RENDER
  const g = c.getContext('2d', { willReadFrequently: true })!
  g.drawImage(canvas, 0, 0)
  return g.getImageData(0, 0, RENDER, RENDER)
}

/** dessinée sur fond noir puis blanc : la différence donne la transparence. `empty` : le blanc seul, que le moteur
 * assombrit vers les bords ; sans lui les coins restent un peu opaques. */
function cut(black: ImageData, white: ImageData, empty: ImageData): string {
  const out = new ImageData(RENDER, RENDER)
  for (let i = 0; i < out.data.length; i += 4) {
    const gap = (white.data[i] - black.data[i] + white.data[i + 1] - black.data[i + 1] + white.data[i + 2] - black.data[i + 2]) / 3
    const full = (empty.data[i] + empty.data[i + 1] + empty.data[i + 2]) / 3 || 255
    const a = Math.max(0, Math.min(255, 255 * (1 - gap / full)))
    if (a < 8) continue
    for (let k = 0; k < 3; k++) out.data[i + k] = Math.min(255, (black.data[i + k] * 255) / a)
    out.data[i + 3] = a
  }
  const big = document.createElement('canvas')
  big.width = big.height = RENDER
  big.getContext('2d')!.putImageData(out, 0, 0)
  const small = document.createElement('canvas')
  small.width = small.height = STILL7_SIZE
  const g = small.getContext('2d')!
  g.imageSmoothingQuality = 'high'
  g.drawImage(big, 0, 0, STILL7_SIZE, STILL7_SIZE)
  return small.toDataURL('image/png')
}

export function renderStill({ assets }: StillRequest): StillPictures {
  const { canvas, scene } = ready()
  const mon = scene.addMon('still', assets)
  try {
    mon.animator.blink = false
    mon.play(0, { fade: 0 })
    mon.animator.seek(0)
    const points = extremePoints(assets.model, assets.motions, 0)
    const shot = (view: { yaw: number; pitch: number }): string => {
      const c = scene.camera
      c.yaw = view.yaw
      c.pitch = view.pitch
      Object.assign(c, frame(points, c.yaw, c.pitch, c.fov, 1, 0.96))
      const on = (v: number): ImageData => {
        scene.background = [[v, v, v], [v, v, v]]
        scene.render(0)
        return grab(canvas)
      }
      mon.visible = false
      const empty = on(1)
      mon.visible = true
      return cut(on(0), on(1), empty)
    }
    return { front: shot(VIEWS.front), back: shot(VIEWS.back) }
  } finally {
    scene.removeMon('still')
  }
}

/** à appeler une fois au démarrage de la fenêtre */
export function installStills(): void {
  window.api.still7?.onRender((request) => {
    let pictures: StillPictures = { front: null, back: null }
    try {
      pictures = renderStill(request)
    } catch (e) {
      console.error('image du modèle :', e)
      engine?.scene.dispose()
      engine = null
    }
    window.api.still7.done(request.id, pictures)
  })
}
