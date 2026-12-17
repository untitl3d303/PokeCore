// Dessin d'un monstre animé de la ROM DS : pièces découpées et recoloriables, ombre, teinte.
import { dsArtScale, dsQuadMatrix, rasterShadow, SHADOW_ALPHA, type DsBox, type DsShadow, type Place } from '@shared/dsStage'
import type { PuppetQuad } from '@shared/mcss'

const MAX_FINE = 8 // agrandissement des pièces : chaque pixel reste un carré net, même quand la pièce tourne
const SHADOW_FINE = 2

export interface PartSheet {
  w: number
  h: number
  idx: Uint8Array // couleur de chaque point de la feuille (0 = vide)
  pal: number[] // couleurs 15 bits
  rgba: Uint32Array // couleurs affichées
  shown: string // palette posée dans `rgba`
  fine: number // agrandissement de `parts`
  parts: Map<string, HTMLCanvasElement> // pièces déjà découpées
}

const to5 = (v: number): number => Math.round((v * 31) / 255)
const to8 = (v: number): number => Math.round((v * 255) / 31)

export function readSheet(im: HTMLImageElement): PartSheet | null {
  const w = im.naturalWidth
  const h = im.naturalHeight
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const g = canvas.getContext('2d', { willReadFrequently: true })
  if (!g || !w || !h) return null
  g.drawImage(im, 0, 0)
  const px = g.getImageData(0, 0, w, h).data
  const pal = [0]
  const known = new Map<number, number>()
  const idx = new Uint8Array(w * h)
  for (let i = 0; i < w * h; i++) {
    if (px[i * 4 + 3] < 128) continue
    const c = to5(px[i * 4]) | (to5(px[i * 4 + 1]) << 5) | (to5(px[i * 4 + 2]) << 10)
    let k = known.get(c)
    if (k === undefined) known.set(c, (k = pal.push(c) - 1))
    idx[i] = k
  }
  const sheet: PartSheet = { w, h, idx, pal, rgba: new Uint32Array(pal.length), shown: '', fine: 0, parts: new Map() }
  paintSheet(sheet)
  return sheet
}

/** Pose les couleurs sur la feuille ; `colors` = [couleurs d'origine, couleurs affichées] pendant une animation d'attaque. */
export function paintSheet(s: PartSheet, colors?: [number[], number[]]): void {
  const key = colors ? colors[1].join(',') : 'normal'
  if (s.shown === key) return
  s.shown = key
  s.parts.clear()
  s.pal.forEach((c, k) => {
    const at = colors ? colors[0].indexOf(c, 1) : -1
    const v = at > 0 ? colors![1][at] : c
    if (k) s.rgba[k] = (0xff000000 | (to8((v >> 10) & 31) << 16) | (to8((v >> 5) & 31) << 8) | to8(v & 31)) >>> 0
  })
}

// Pièce découpée, avec une marge d'un pixel d'origine : les pièces voisines de la feuille ne débordent pas.
// Un bord plein (pièce coupée au milieu du corps) déborde d'un demi-pixel dans la marge, en répétant sa couleur :
// deux pièces qui se touchent se chevauchent alors un peu, et le fond ne passe plus entre elles (cou de Lokhlass).
function partOf(s: PartSheet, q: PuppetQuad, fine: number): HTMLCanvasElement {
  if (s.fine !== fine) s.parts.clear()
  s.fine = fine
  const key = `${q.sx},${q.sy},${q.sw},${q.sh}`
  const hit = s.parts.get(key)
  if (hit) return hit
  const c = document.createElement('canvas')
  c.width = (q.sw + 2) * fine
  c.height = (q.sh + 2) * fine
  const g = c.getContext('2d')
  if (g) {
    const data = g.createImageData(c.width, c.height)
    const out = new Uint32Array(data.data.buffer)
    const ext = Math.ceil(fine / 2)
    for (let y = fine - ext; y < c.height - fine + ext; y++)
      for (let x = fine - ext; x < c.width - fine + ext; x++) {
        const sx = q.sx + Math.min(q.sw - 1, Math.max(0, Math.floor(x / fine) - 1))
        const sy = q.sy + Math.min(q.sh - 1, Math.max(0, Math.floor(y / fine) - 1))
        if (sx < s.w && sy < s.h) out[y * c.width + x] = s.rgba[s.idx[sy * s.w + sx]]
      }
    g.putImageData(data, 0, 0)
  }
  s.parts.set(key, c)
  return c
}

export interface Drawing {
  sheet: PartSheet
  quads: PuppetQuad[]
  place: Place
  shadow: DsShadow | null
  box: DsBox // zone couverte par la toile, en pixels DS autour du sol
  tint: { rgb: [number, number, number]; alpha: number } | null
}

/** Dessine le monstre puis son ombre dessous ; la toile couvre `box`, quelle que soit sa résolution. */
export function drawPuppet(g: CanvasRenderingContext2D, d: Drawing, shade: HTMLCanvasElement): void {
  const { width, height } = g.canvas
  const k = width / (d.box.x1 - d.box.x0)
  g.setTransform(1, 0, 0, 1, 0, 0)
  g.globalAlpha = 1
  g.globalCompositeOperation = 'source-over'
  g.clearRect(0, 0, width, height)
  g.imageSmoothingEnabled = true
  g.imageSmoothingQuality = 'high'
  const fine = Math.min(MAX_FINE, Math.max(2, Math.ceil(dsArtScale(d.place) * k)))
  for (const q of d.quads) {
    const [a, b, c, e, x, y] = dsQuadMatrix(d.place, q)
    g.setTransform(a * k, b * k, c * k, e * k, (x - d.box.x0) * k, (y - d.box.y0) * k)
    g.drawImage(partOf(d.sheet, q, fine), -1, -1, q.sw + 2, q.sh + 2)
  }
  g.setTransform(1, 0, 0, 1, 0, 0)
  if (d.tint) {
    g.globalCompositeOperation = 'source-atop'
    g.globalAlpha = d.tint.alpha
    g.fillStyle = `rgb(${d.tint.rgb.join(',')})`
    g.fillRect(0, 0, width, height)
  }
  const sg = d.shadow && shade.getContext('2d')
  if (!sg || !d.shadow) return
  const w = (shade.width = (d.box.x1 - d.box.x0) * SHADOW_FINE)
  const h = (shade.height = (d.box.y1 - d.box.y0) * SHADOW_FINE)
  const mask = new Uint8Array(w * h)
  const { idx, w: sw } = d.sheet
  rasterShadow(mask, w, h, SHADOW_FINE, -d.box.x0 * SHADOW_FINE, -d.box.y0 * SHADOW_FINE, d.place, d.shadow, d.quads, (x, y) => idx[y * sw + x] > 0)
  const data = sg.createImageData(w, h)
  for (let i = 0; i < mask.length; i++) if (mask[i]) data.data[i * 4 + 3] = 255
  sg.putImageData(data, 0, 0)
  g.globalCompositeOperation = 'destination-over'
  g.globalAlpha = SHADOW_ALPHA
  g.drawImage(shade, 0, 0, width, height)
}
