// Paquet de modèles « GF » (magique 0x00010000) : modèles, textures et programmes, chacun nommé et placé.
import { Reader } from './reader'

export const PACK_MAGIC = 0x00010000

export interface PackItem {
  name: string
  data: Uint8Array
}

export interface ModelPack {
  models: PackItem[]
  textures: PackItem[]
  vertexShaders: PackItem[]
  geometryShaders: PackItem[]
  fragmentShaders: PackItem[]
}

export function parseModelPack(bytes: Uint8Array): ModelPack | null {
  if (bytes.length < 24) return null
  const r = new Reader(bytes)
  if (r.u32() !== PACK_MAGIC) return null
  const counts = Array.from({ length: 5 }, () => r.u32())
  const entries = counts.map((n) =>
    Array.from({ length: n }, () => {
      const here = r.at + 4
      r.at = r.u32()
      const name = r.str()
      const at = r.u32()
      r.at = here
      return { name, at }
    })
  )
  // chaque morceau finit où le suivant commence
  const starts = entries.flat().map((e) => e.at).sort((a, b) => a - b)
  const items = entries.map((list) => list.map(({ name, at }) => ({ name, data: bytes.subarray(at, starts.find((s) => s > at) ?? bytes.length) })))
  return { models: items[0], textures: items[1], vertexShaders: items[2], geometryShaders: items[3], fragmentShaders: items[4] }
}

/**
 * Parcourt les sections d'un fichier GF (modèle, texture, programme) et rend l'endroit où finit la dernière.
 * Une lecture juste retombe sur la taille du morceau, au remplissage près.
 */
export function gfEnd(bytes: Uint8Array): number {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  let at = 16
  let end = at
  while (at + 16 <= bytes.length) {
    const name = String.fromCharCode(...bytes.subarray(at, at + 4))
    if (!/^[a-z]{4}$/.test(name)) break
    end = at + 16 + view.getUint32(at + 8, true)
    at = Math.ceil(end / 16) * 16
  }
  return end
}
