// Roche de l'Île Aurore : glisse vers sa case et prend la palette de l'étape (couleurs lues dans la ROM).
import type Phaser from 'phaser'

const rgb = (c: number): [number, number, number] => [0, 5, 10].map((s) => Math.round((((c >> s) & 31) * 255) / 31)) as [number, number, number]

// Texture de la roche recolorée : chaque pixel prend, dans la palette voulue, la couleur de même rang que la sienne.
export function rockTexture(scene: Phaser.Scene, base: string, from: number[], to: number[], step: number): string {
  if (step === 0) return base
  const key = `${base}-roche${step}`
  if (scene.textures.exists(key)) return key
  const source = scene.textures.get(base)
  const img = source.getSourceImage() as HTMLImageElement
  const canvas = scene.textures.createCanvas(key, img.width, img.height)
  if (!canvas) return base
  const g = canvas.getContext()
  g.drawImage(img, 0, 0)
  const data = g.getImageData(0, 0, img.width, img.height)
  const colors = from.map(rgb)
  const seen = new Map<number, [number, number, number]>()
  for (let i = 0; i < data.data.length; i += 4) {
    if (!data.data[i + 3]) continue
    const [r, gr, b] = [data.data[i], data.data[i + 1], data.data[i + 2]]
    const k = (r << 16) | (gr << 8) | b
    let out = seen.get(k)
    if (!out) {
      // rang le plus proche (l'extraction et ce calcul n'arrondissent pas forcément pareil) ; 0 = transparent
      let best = 1
      let dist = Infinity
      for (let c = 1; c < colors.length; c++) {
        const d = (colors[c][0] - r) ** 2 + (colors[c][1] - gr) ** 2 + (colors[c][2] - b) ** 2
        if (d < dist) [best, dist] = [c, d]
      }
      seen.set(k, (out = rgb(to[best])))
    }
    data.data.set(out, i)
  }
  g.putImageData(data, 0, 0)
  canvas.refresh()
  for (const name of source.getFrameNames()) {
    const f = source.get(name)
    canvas.add(name, 0, f.cutX, f.cutY, f.cutWidth, f.cutHeight)
  }
  return key
}
