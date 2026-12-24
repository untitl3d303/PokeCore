// Textures du sol affinées pour le décor net : 4 fois plus grandes, sans aucune couleur nouvelle. Gardées en mémoire
// par texture. Une texture qui ne se répète pas ne prend pas ses voisins à l'autre bord.
import type { DsModel, DsTextureImage } from '../../../shared/ds3d/mdl0'

type Pick_ = (x: number, y: number) => number

// voisin d'un pixel : par l'autre bord si la texture se répète, sinon le pixel du bord
function reader(t: DsTextureImage, repeatX: boolean, repeatY: boolean): Pick_ {
  const { w, h } = t
  const px = new Uint32Array(t.rgba.slice().buffer)
  const side = (v: number, size: number, repeat: boolean): number => (repeat ? ((v % size) + size) % size : v < 0 ? 0 : v >= size ? size - 1 : v)
  return (x, y) => px[side(y, h, repeatY) * w + side(x, w, repeatX)]
}

// Chaque pixel devient 4, en ne reprenant que des couleurs voisines déjà là.
function doubled(t: DsTextureImage, rx: boolean, ry: boolean): DsTextureImage {
  const { w, h } = t
  const at = reader(t, rx, ry)
  const out = new Uint32Array(w * h * 4)
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const p = at(x, y)
      const a = at(x, y - 1)
      const b = at(x + 1, y)
      const c = at(x - 1, y)
      const d = at(x, y + 1)
      const o = (y * 2 * w + x) * 2
      out[o] = c === a && c !== d && a !== b ? a : p
      out[o + 1] = a === b && a !== c && b !== d ? b : p
      out[o + w * 2] = d === c && d !== b && c !== a ? c : p
      out[o + w * 2 + 1] = b === d && b !== a && d !== c ? d : p
    }
  return { w: w * 2, h: h * 2, rgba: new Uint8Array(out.buffer) }
}

// Diagonales seules, x4 : un coin n'est coupé que si l'escalier continue ; points, carrés et angles droits restent.
function stairs(t: DsTextureImage, rx: boolean, ry: boolean): DsTextureImage {
  const { w, h } = t
  const at = reader(t, rx, ry)
  const W = w * 4
  const out = new Uint32Array(W * h * 4)
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const p = at(x, y)
      for (let b = 0; b < 4; b++) for (let a = 0; a < 4; a++) out[(y * 4 + b) * W + x * 4 + a] = p
      for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        const o = at(x, y + sy) // couleur de l'autre côté du coin
        if (o === p || at(x + sx, y) !== o || at(x + sx, y + sy) !== o) continue
        if (at(x - sx, y) !== p && at(x, y - sy) !== p) continue
        const up = at(x - sx, y + sy) === p
        const side = at(x + sx, y - sy) === p
        // 45 degrés : la marche continue des deux côtés ; pente douce : marche de deux pixels
        const legs = up && side ? 2 : (up || side) && at(x - sx, y - sy) === p ? 1 : (at(x - sx, y) === p && at(x - 2 * sx, y + sy) === p) || (at(x, y - sy) === p && at(x + sx, y - 2 * sy) === p) ? 1 : 0
        for (let b = 0; b < legs; b++) for (let a = 0; a < legs - b; a++) out[(y * 4 + (sy < 0 ? b : 3 - b)) * W + x * 4 + (sx < 0 ? a : 3 - a)] = o
      }
    }
  return { w: W, h: h * 4, rgba: new Uint8Array(out.buffer) }
}

const memo = new WeakMap<DsTextureImage, Map<number, DsTextureImage>>()
function refined(t: DsTextureImage, ground: 1 | 2, rx: boolean, ry: boolean): DsTextureImage {
  let m = memo.get(t)
  if (!m) memo.set(t, (m = new Map()))
  const key = ground * 4 + (rx ? 2 : 0) + (ry ? 1 : 0)
  let r = m.get(key)
  if (!r) m.set(key, (r = ground === 1 ? stairs(t, rx, ry) : doubled(doubled(t, rx, ry), rx, ry)))
  return r
}

const models = new WeakMap<DsModel, Map<number, DsModel>>()

/** Le modèle avec ses textures affinées (une par façon de se répéter : les morceaux pointent sur la leur). */
export function refinedModel(model: DsModel, ground: 0 | 1 | 2): DsModel {
  if (!ground) return model
  let m = models.get(model)
  if (!m) models.set(model, (m = new Map()))
  let out = m.get(ground)
  if (out) return out
  const textures: DsTextureImage[] = []
  const parts = model.parts.map((p) => {
    if (p.texture < 0) return p
    const t = refined(model.textures[p.texture], ground, p.wrap[0] === 1, p.wrap[1] === 1)
    const i = textures.indexOf(t)
    return { ...p, texture: i >= 0 ? i : textures.push(t) - 1 }
  })
  m.set(ground, (out = { ...model, parts, textures }))
  return out
}
