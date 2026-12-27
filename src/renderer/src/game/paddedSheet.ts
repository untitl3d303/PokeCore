import type Phaser from 'phaser'

// Planche d'images avec une marge autour de chaque image (bords recopiés). Sans marge, un pixel de l'écran tombé pile
// au bord d'un sprite pouvait lire l'image voisine : traits fins à côté du joueur et dans l'eau.
// Même image déjà en place sous cette clé : gardée telle quelle (rien à refaire en changeant de carte) ; autre image : remplacée.
const sources = new WeakMap<Phaser.Textures.Texture, HTMLImageElement | HTMLCanvasElement>()
const sameImage = (a: HTMLImageElement | HTMLCanvasElement | undefined, b: HTMLImageElement | HTMLCanvasElement): boolean =>
  a === b || (!!a && 'src' in a && 'src' in b && a.src === b.src)

// En deux passes par bandes entières (les colonnes, puis les lignes) : 9 dessins par vignette figeaient le jeu
// 50 ms en entrant sur une grande carte.
export function padSheet(image: CanvasImageSource, fw: number, fh: number, cols: number, rows: number): HTMLCanvasElement {
  // 3 bandes par axe : bord d'avant (1 px), image, bord d'après (1 px) -> [source, taille, destination]
  const bands = (len: number): [number, number, number][] => [[0, 1, 0], [0, len, 1], [len - 1, 1, len + 1]]
  const canvas = (w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] => {
    const c = document.createElement('canvas')
    c.width = w
    c.height = h
    return [c, c.getContext('2d')!]
  }
  const [wide, across] = canvas(cols * (fw + 2), rows * fh)
  for (let c = 0; c < cols; c++)
    for (const [sx, w, dx] of bands(fw)) across.drawImage(image, c * fw + sx, 0, w, rows * fh, c * (fw + 2) + dx, 0, w, rows * fh)
  const [out, down] = canvas(wide.width, rows * (fh + 2))
  for (let r = 0; r < rows; r++)
    for (const [sy, h, dy] of bands(fh)) down.drawImage(wide, 0, r * fh + sy, wide.width, h, 0, r * (fh + 2) + dy, wide.width, h)
  return out
}

export function addPaddedSheet(
  textures: Phaser.Textures.TextureManager,
  key: string,
  image: HTMLImageElement | HTMLCanvasElement,
  fw: number,
  fh: number
): Phaser.Textures.Texture | null {
  if (textures.exists(key)) {
    const old = textures.get(key)
    if (sameImage(sources.get(old), image)) return old
    textures.remove(key)
  }
  const cols = Math.floor(image.width / fw)
  const rows = Math.floor(image.height / fh)
  const out = padSheet(image, fw, fh, cols, rows)
  const tex = textures.addSpriteSheet(key, out as unknown as HTMLImageElement, { frameWidth: fw, frameHeight: fh, margin: 1, spacing: 2 })
  if (tex) sources.set(tex, image)
  return tex
}
