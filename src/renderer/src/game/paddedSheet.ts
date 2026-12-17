import type Phaser from 'phaser'

// Planche d'images avec une marge autour de chaque image (bords recopiés). Sans marge, un pixel de l'écran tombé pile
// au bord d'un sprite pouvait lire l'image voisine : traits fins à côté du joueur et dans l'eau.
// Même image déjà en place sous cette clé : gardée telle quelle (rien à refaire en changeant de carte) ; autre image : remplacée.
const sources = new WeakMap<Phaser.Textures.Texture, HTMLImageElement | HTMLCanvasElement>()
const sameImage = (a: HTMLImageElement | HTMLCanvasElement | undefined, b: HTMLImageElement | HTMLCanvasElement): boolean =>
  a === b || (!!a && 'src' in a && 'src' in b && a.src === b.src)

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
  const out = document.createElement('canvas')
  out.width = cols * (fw + 2)
  out.height = rows * (fh + 2)
  const ctx = out.getContext('2d')!
  // 3 bandes par axe : bord d'avant (1 px), image, bord d'après (1 px) -> [source, taille, destination]
  const bands = (len: number): [number, number, number][] => [[0, 1, 0], [0, len, 1], [len - 1, 1, len + 1]]
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++)
      for (const [sx, w, dx] of bands(fw))
        for (const [sy, h, dy] of bands(fh)) ctx.drawImage(image, c * fw + sx, r * fh + sy, w, h, c * (fw + 2) + dx, r * (fh + 2) + dy, w, h)
  const tex = textures.addSpriteSheet(key, out as unknown as HTMLImageElement, { frameWidth: fw, frameHeight: fh, margin: 1, spacing: 2 })
  if (tex) sources.set(tex, image)
  return tex
}
