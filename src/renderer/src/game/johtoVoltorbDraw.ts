// Dessin de la Voltorbataille : les deux écrans de la DS côte à côte (512 x 192), textes du jeu par-dessus.
import { BOTTOM_X, placements, shownLevel, type VoltorbArt, type VoltorbView } from '@shared/johtoVoltorb'

export const SCALE = 2
export type VoltorbImages = Map<string, HTMLImageElement>

export async function loadVoltorbImages(art: VoltorbArt): Promise<VoltorbImages> {
  const all = new Set<string>([art.bottom, art.top, ...art.pages, ...art.face, ...art.tilted, ...art.turn, ...art.points, ...art.bombs, ...art.coins, ...art.marks,
    ...[...Object.values(art.sprites), ...art.toggles, ...art.spark, ...art.boom].map((s) => s.png)])
  const images: VoltorbImages = new Map()
  await Promise.all([...all].map((png) => new Promise<void>((done, fail) => {
    const img = new Image()
    img.onload = () => done(void images.set(png, img))
    img.onerror = () => fail(new Error('image illisible'))
    img.src = `data:image/png;base64,${png}`
  })))
  return images
}

/** Texte du jeu sans ses codes : {103:n}, {132:n}… = n-ième valeur à glisser. */
export const fill = (text: string, ...values: (string | number)[]): string =>
  text.replace(/\{[0-9a-f]+:(\d*)[^}]*\}/g, (code, n: string) => (code.startsWith('{205') ? '' : String(values[Number(n)] ?? '')))

export function drawVoltorb(g: CanvasRenderingContext2D, img: VoltorbImages, art: VoltorbArt, v: VoltorbView, player: string): void {
  g.setTransform(SCALE, 0, 0, SCALE, 0, 0)
  g.imageSmoothingEnabled = false
  g.clearRect(0, 0, 512, 192)
  for (const p of placements(art, v)) g.drawImage(img.get(p.png)!, p.x, p.y)
  // texte centré dans un cadre de l'écran du jeu
  const text = (s: string, x: number, y: number, w: number, h: number, color = '#333', size = 10): void => {
    const lines = fill(s, player).split('\n')
    const step = Math.min(size + 2, h / lines.length)
    g.font = `bold ${size}px monospace`
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillStyle = color
    lines.forEach((l, k) => g.fillText(l, x + w / 2, y + h / 2 + (k - (lines.length - 1) / 2) * step, w))
  }
  const t = art.texts
  const white = '#fff'
  if (v.page === null) {
    text(fill(t[0], shownLevel(v.round.level)), 8, 8, 240, 16, white, 11)
    text(t[1], 8, 24, 240, 16, white, 9)
    text(t[2], 104, 48, 144, 24, white, 9)
    text(t[3], 104, 80, 144, 24, white, 9)
    text(t[4], 8, 112, 152, 32)
    text(t[5], 8, 152, 152, 32)
  } else if (v.page === 0) {
    text(t[11], 8, 38, 240, 48, '#333', 8)
    text(t[12], 72, 110, 176, 36, '#333', 8)
    text(t[13], 72, 150, 176, 36, '#333', 8)
  } else if (v.page === 1) text(t[9], 8, 134, 240, 48, '#333', 8)
  else text(t[10], 8, 118, 240, 66, '#333', 8)
  text(t[v.memo ? 7 : 6], BOTTOM_X + 196, 43, 56, 28, '#333', 8)
  text(t[8], BOTTOM_X + 196, 168, 56, 16, white, 9)
}
