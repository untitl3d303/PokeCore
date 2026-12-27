// Textures animées de 5e génération (eau, fleurs, drapeaux) : le jeu recopie des images par-dessus une texture du décor.
// Un paquet par numéro `patternAnim` ; chaque animation = images clés (GFBTP) + textures de ces images (BTX0).
import { decodeTexture } from '../../../shared/dsEffect/spa'
import { g3dBlocks, g3dDict, u16, u32 } from '../../../shared/ds3d/g3d'
import type { DsTextureImage } from '../../../shared/ds3d/mdl0'
import { parseTex0 } from '../../../shared/ds3d/tex0'
import { unpacked, type NdsRom } from '../ndsRom'
import { readGen5Areas } from './gen5Areas'

export const GEN5_TEX_ANIMS = 'a/0/6/9'
const AREA_TEXTURES = 'a/0/1/4'

export interface Gen5TexTarget {
  texture: string // texture du décor remplacée
  frames: { at: number; texture: string; image: DsTextureImage }[]
}

export interface Gen5TexAnim {
  length: number // en images de jeu
  targets: Gen5TexTarget[]
}

interface Key {
  at: number
  texture: number
  palette: number
}

function parseKeys(b: Buffer, o: number): { length: number; targets: Key[][] } {
  const pad = (n: number): number => (n + 3) & ~3
  const count = b.readUInt32LE(o)
  const times = o + 4
  const textures = times + pad(count * 2)
  const palettes = textures + pad(count)
  let p = palettes + pad(count)
  const n = b.readUInt32LE(p)
  const firsts = Array.from({ length: n }, (_, i) => b[p + 4 + i])
  p += 4 + pad(n)
  const targets = firsts.map((first, i) =>
    Array.from({ length: (firsts[i + 1] ?? count) - first }, (_, k): Key => {
      const at = first + k
      return { at: b.readUInt16LE(times + at * 2), texture: b[textures + at], palette: b[palettes + at] }
    })
  )
  return { length: b.readUInt32LE(p), targets }
}

// La texture remplacée porte le nom de la plus petite texture montrée avant la dernière image clé (la 1re, en pratique).
function replaced(keys: Key[]): number {
  const last = keys[keys.length - 1].at
  let low = keys[0].texture
  keys.forEach((k, i) => {
    const shown = i === 0 ? last > 0 : k.at < last && (keys[i + 1]?.at ?? last) > k.at
    if (shown) low = Math.min(low, k.texture)
  })
  return low
}

// Palettes d'un fichier de textures : nom -> octets à partir de la palette.
function paletteBytes(b: Buffer): Map<string, Buffer> {
  const o = g3dBlocks(b).get('TEX0')
  if (o === undefined) return new Map()
  const data = o + u32(b, o + 0x38)
  return new Map(g3dDict(b, o + u16(b, o + 0x34)).map(({ name, at }) => [name, b.subarray(data + (u16(b, at) << 3))]))
}

/** `palettes` : celles du décor. Le jeu ne recopie que les pixels, ses couleurs à lui restent (fleurs, feu). */
export function parseGen5TexPack(b: Buffer, palettes?: Map<string, Buffer>): Gen5TexAnim[] {
  return Array.from({ length: b.readUInt32LE(0) }, (_, i): Gen5TexAnim => {
    const at = b.readUInt32LE(4 + i * 8)
    const btx = b.readUInt32LE(8 + i * 8)
    const file = b.subarray(btx, btx + b.readUInt32LE(btx + 8))
    const block = g3dBlocks(file).get('TEX0')
    if (block === undefined) throw new Error("textures d'animation illisibles")
    const tex = parseTex0(file, block)
    const texData = block + u32(file, block + 0x14)
    const images = new Map<string, DsTextureImage>()
    const image = (t: number, p: number, target: string): DsTextureImage => {
      const own = palettes?.get(`${target}_pl`)
      const key = `${t}:${p}:${own ? target : ''}`
      let img = images.get(key)
      if (!img) {
        const x = tex.textures[t]
        const bpp = [0, 0, 2, 4, 8][x.fmt] // formats à palette
        const from = texData + x.offset
        const rgba =
          own && bpp ? decodeTexture(x.fmt, x.w, x.h, file.subarray(from, from + (x.w * x.h * bpp) / 8), own, x.color0Clear) : tex.decode(t, p)
        if (!rgba) throw new Error(`image d'animation illisible : ${x.name}`)
        images.set(key, (img = { w: x.w, h: x.h, rgba }))
      }
      return img
    }
    const { length, targets } = parseKeys(b, at)
    return {
      length,
      targets: targets.map((keys) => {
        const texture = tex.textures[replaced(keys)].name
        return { texture, frames: keys.map((k) => ({ at: k.at, texture: tex.textures[k.texture].name, image: image(k.texture, k.palette, texture) })) }
      })
    }
  })
}

const cache = new WeakMap<NdsRom, Map<string, Gen5TexAnim[]>>()

/** `area` (numéro de décor) : images aux couleurs de ce décor, comme à l'écran. Sans lui, celles du paquet. */
export function readGen5TexAnims(rom: NdsRom, pack: number, area?: number): Gen5TexAnim[] {
  let packs = cache.get(rom)
  if (!packs) cache.set(rom, (packs = new Map()))
  const textures = area === undefined ? undefined : readGen5Areas(rom)[area]?.textures
  const key = `${pack}:${textures ?? ''}`
  let out = packs.get(key)
  if (!out) {
    const b = rom.narc(GEN5_TEX_ANIMS)[pack]
    if (!b) throw new Error(`paquet d'animations absent : ${pack}`)
    const palettes = textures === undefined ? undefined : paletteBytes(unpacked(rom.narc(AREA_TEXTURES)[textures]))
    packs.set(key, (out = parseGen5TexPack(unpacked(b), palettes)))
  }
  return out
}
