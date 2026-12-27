// Personnages du terrain d'Unys : la table « numéro de personnage -> image et réglages » et leurs planches
// de textures. La table est un seul bloc (nombre, puis des fiches de 28 octets), contrôlé à la lecture.
import { g3dBlocks } from '../../../shared/ds3d/g3d'
import { parseTex0 } from '../../../shared/ds3d/tex0'
import type { Image } from '../gen4/gen4Overworld'
import { unpacked, type NdsRom } from '../ndsRom'

const TABLE = 'a/0/4/7'
const GRAPHICS = 'a/0/4/8'
const RECORD = 28
const KINDS = ['none', 'sprite', 'model'] as const
const SIZES = [32, 16, 64] // côté d'une image, en pixels, selon la fiche

export interface Gen5Actor {
  code: number
  kind: (typeof KINDS)[number]
  controller: number // jeu d'animations : dit à quoi sert chaque image
  size: number
  shadow: boolean
  gender: number // 0 garçon, 1 fille, 2 aucun
  collision: { width: number; height: number } // en cases
  offset: { x: number; y: number; z: number } // décalage du dessin
  resource: number // rang dans l'archive des images
}

const tables = new WeakMap<NdsRom, Map<number, Gen5Actor>>()

export function parseGen5ActorTable(b: Buffer, graphics: number): Map<number, Gen5Actor> {
  const fail = (): never => {
    throw new Error('table des personnages illisible')
  }
  const count = b.length >= 4 ? b.readUInt32LE(0) : 0
  if (!count || b.length !== 4 + count * RECORD) fail()
  const out = new Map<number, Gen5Actor>()
  for (let at = 4; at < b.length; at += RECORD) {
    const code = b.readUInt16LE(at)
    const kind = KINDS[b[at + 2]]
    const size = SIZES[b[at + 7]]
    const resource = b.readUInt16LE(at + 16)
    if (!kind || !size || out.has(code) || (kind !== 'none' && resource >= graphics)) fail()
    out.set(code, {
      code,
      kind,
      controller: b[at + 9],
      size,
      shadow: b[at + 4] !== 0,
      gender: b[at + 10],
      collision: { width: b[at + 11], height: b[at + 12] },
      offset: { x: b.readInt8(at + 13), y: b.readInt8(at + 14), z: b.readInt8(at + 15) },
      resource
    })
  }
  return out
}

export function readGen5Actors(rom: NdsRom): Map<number, Gen5Actor> {
  let t = tables.get(rom)
  if (!t) tables.set(rom, (t = parseGen5ActorTable(rom.narc(TABLE)[0], rom.narc(GRAPHICS).length)))
  return t
}

const rank = (name: string): number => parseInt(name.slice(name.lastIndexOf('.') + 1), 10) || 0

/** Images d'un personnage, dans l'ordre de leur numéro ; vide pour un modèle 3D, un absent ou un illisible. */
export function gen5ActorImages(rom: NdsRom, code: number): Image[] {
  const actor = readGen5Actors(rom).get(code)
  if (actor?.kind !== 'sprite') return []
  const b = unpacked(rom.narc(GRAPHICS)[actor.resource])
  if (b.toString('latin1', 0, 4) !== 'BTX0') return []
  const at = g3dBlocks(b).get('TEX0')
  if (at === undefined) return []
  const t = parseTex0(b, at)
  const order = t.textures.map((x, i) => ({ x, i })).sort((a, b) => rank(a.x.name) - rank(b.x.name))
  const out: Image[] = []
  for (const { x, i } of order) {
    const rgba = t.decode(i, t.palettes.length === t.textures.length ? i : 0)
    if (!rgba) return []
    out.push({ w: x.w, h: x.h, rgba })
  }
  return out
}
