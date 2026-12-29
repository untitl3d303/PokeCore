// La prairie (btl_G_kusa) : ses morceaux de la ROM rangés par genre, envoyés à la carte graphique.
import type { SubMesh, Texture, TextureUnit } from '../../../../shared/n3ds/types'
import type { Mon, Piece } from '../mon'
import { bake, once } from './bakeClient'
import { layerOf } from './pieces'
import { affine } from './sowing'
import type { Build } from './types'

export interface Entry {
  genre: 'mer' | 'sol' | 'roche' | 'touffe' | 'lointain' | 'palme' | 'feuillage'
  /** hors de l'arène : couche N (autour) ou F (lointain) */
  couche: '' | 'N' | 'F'
  nom: string
  mon: Mon
  piece: Piece
  sub: SubMesh
  image: Texture
  unit: TextureUnit
}

export function sortMeadow(layers: Mon[]): Entry[] {
  const entries: Entry[] = []
  for (const mon of layers) {
    const layer = layerOf(mon.assets.model)
    for (const piece of mon.pieces) {
      const nom = piece.material.name
      if (/_all_/.test(nom)) continue
      const unit = mon.assets.model.materials.find((x) => x.name === nom)?.textures
      const first = unit?.find((u) => u.unit === 0) ?? unit?.[0]
      const image = first && mon.assets.textures[first.texture]
      if (!first || !image) continue
      const kind = /_([a-z]+)\d*$/.exec(nom)?.[1] ?? ''
      const moving = mon.assets.model.bones.length > 1
      const genre = /sea/.test(nom) ? 'mer' : kind === 'jime' ? 'sol' : kind === 'iwa' ? 'roche' : kind === 'kusa' ? 'touffe' : kind === 'yama' ? 'lointain' : kind === 'yasi' && moving ? 'palme' : 'feuillage'
      entries.push({ genre, couche: layer === 'N' || layer === 'F' ? layer : '', nom, mon, piece, sub: piece.sub, image, unit: first })
    }
  }
  return entries
}

/** une image de la ROM telle quelle sur la carte graphique */
export function romTexture(build: Build, rgba: Uint8Array, width: number, height: number, wrapS: number, wrapT: number, mips = true): WebGLTexture {
  const gl = build.gl
  gl.activeTexture(gl.TEXTURE0)
  const t = build.bag.texture()
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, rgba)
  if (mips) {
    gl.generateMipmap(gl.TEXTURE_2D)
    build.bag.anisotropy(gl.TEXTURE_2D)
  }
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrapS)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrapT)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
  return t
}

export const wrapMode = (gl: WebGL2RenderingContext, v: number): number => (v === 2 ? gl.REPEAT : v === 3 ? gl.MIRRORED_REPEAT : gl.CLAMP_TO_EDGE)

/** texture d'une entrée, partagée entre les morceaux qui lisent la même image */
export function textureCache(build: Build): (e: Entry) => WebGLTexture {
  const made = new Map<string, WebGLTexture>()
  return (e) => {
    const key = `${e.unit.texture}/${e.unit.wrapU}/${e.unit.wrapV}`
    let t = made.get(key)
    if (!t) made.set(key, (t = romTexture(build, e.image.rgba, e.image.width, e.image.height, wrapMode(build.gl, e.unit.wrapU), wrapMode(build.gl, e.unit.wrapV))))
    return t
  }
}

/** le plateau : ses deux disques de sol, leurs textures et la carte herbe / terre de leurs sommets */
export async function meadowFloor(build: Build, entries: Entry[], texture: (e: Entry) => WebGLTexture) {
  const gl = build.gl
  const floors = entries.filter((e) => e.genre === 'sol' && !e.couche)
  const disk = floors.find((e) => e.sub.positions.length / 3 < 60)
  const blend = floors.find((e) => e !== disk)
  const unit = blend && blend.mon.assets.model.materials.find((x) => x.name === blend.nom)?.textures.find((u) => u.unit === 1)
  const image = unit && blend.mon.assets.textures[unit.texture]
  if (!disk || !blend || !unit || !image) throw new Error('plateau de la prairie non reconnu')
  const control = await once('meadow:control', () => bake('control', [disk.sub, blend.sub], 512, 1800), build.place)
  await build.breathe()
  const map = romTexture(build, control, 512, 512, gl.CLAMP_TO_EDGE, gl.CLAMP_TO_EDGE, false)
  const second = romTexture(build, image.rgba, image.width, image.height, wrapMode(gl, unit.wrapU), wrapMode(gl, unit.wrapV))
  const a0 = affine(disk.sub), am = affine(blend.sub)
  return {
    map,
    first: texture(disk),
    second,
    u0: a0.u,
    v0: a0.v,
    u1: am.u.map((v, i) => unit.scale[0] * (v - (i === 2 ? unit.translation[0] : 0))),
    v1: am.v.map((v, i) => unit.scale[1] * (v - (i === 2 ? unit.translation[1] : 0)))
  }
}

/** taille d'un texel dans le monde, moyenne sur le maillage */
export function texelSize(e: Entry): number {
  const P = e.sub.positions, T = e.sub.uvs[0]!, I = e.sub.indices
  let world = 0, uv = 0
  for (let i = 0; i < I.length; i += 3) {
    const [a, b, c] = [I[i], I[i + 1], I[i + 2]]
    const u = [0, 1, 2].map((k) => P[b * 3 + k] - P[a * 3 + k]), v = [0, 1, 2].map((k) => P[c * 3 + k] - P[a * 3 + k])
    world += Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0])
    uv += Math.abs((T[b * 2] - T[a * 2]) * (T[c * 2 + 1] - T[a * 2 + 1]) - (T[c * 2] - T[a * 2]) * (T[b * 2 + 1] - T[a * 2 + 1]))
  }
  return Math.sqrt(world / (uv * e.image.width * e.image.height))
}
