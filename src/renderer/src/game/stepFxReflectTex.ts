// Image d'un personnage aux couleurs de son reflet : les couleurs de sa palette sont remplacées une à une par celles de
// la palette « reflet » de la console. Une seule copie par planche.
import type Phaser from 'phaser'
import type { StepFxReflect } from '@shared/stepFxRules'

type Lut = StepFxReflect['luts'][number]
const made = new WeakMap<Phaser.Textures.Texture, string | null>()

// Palette d'un personnage : par son numéro d'objet, sinon celle qui contient toutes les couleurs de l'image.
function lutOf(r: StepFxReflect, key: string, px: Uint8ClampedArray): Lut | null {
  const id = /^spr-(\d+)$/.exec(key)?.[1]
  if (id !== undefined && r.of[Number(id)] !== undefined) return r.luts[r.of[Number(id)]]
  const colors = new Set<number>()
  for (let i = 0; i < px.length; i += 4) if (px[i + 3] > 0) colors.add((px[i] << 16) | (px[i + 1] << 8) | px[i + 2])
  return r.luts.find((l) => [...colors].every((c) => l.from.includes(c))) ?? null
}

function build(scene: Phaser.Scene, base: Phaser.Textures.Texture, r: StepFxReflect): string | null {
  const source = base.getSourceImage() as HTMLImageElement
  if (!source.width) return null
  const canvas = document.createElement('canvas')
  canvas.width = source.width
  canvas.height = source.height
  const ctx = canvas.getContext('2d')!
  ctx.drawImage(source, 0, 0)
  const data = ctx.getImageData(0, 0, canvas.width, canvas.height)
  const px = data.data
  const lut = lutOf(r, base.key, px)
  if (!lut) return null
  for (let i = 0; i < px.length; i += 4) {
    const k = px[i + 3] > 0 ? lut.from.indexOf((px[i] << 16) | (px[i + 1] << 8) | px[i + 2]) : -1
    if (k < 0) continue
    px[i] = lut.to[k] >> 16
    px[i + 1] = (lut.to[k] >> 8) & 255
    px[i + 2] = lut.to[k] & 255
  }
  ctx.putImageData(data, 0, 0)
  const name = `reflet:${base.key}`
  if (scene.textures.exists(name)) scene.textures.remove(name)
  const tex = scene.textures.addCanvas(name, canvas)
  if (!tex) return null
  for (const f of base.getFrameNames()) {
    const frame = base.get(f)
    tex.add(f, 0, frame.cutX, frame.cutY, frame.cutWidth, frame.cutHeight)
  }
  return name
}

/** Nom de la planche « reflet » d'une planche ; null = palette sans jumelle (l'appelant garde la planche d'origine). */
export function reflectTexture(scene: Phaser.Scene, base: Phaser.Textures.Texture, r: StepFxReflect): string | null {
  let name = made.get(base)
  if (name === undefined || (name !== null && !scene.textures.exists(name))) made.set(base, (name = build(scene, base, r)))
  return name
}
