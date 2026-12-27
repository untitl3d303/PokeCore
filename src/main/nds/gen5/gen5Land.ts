// Terrains de 5e génération : un fichier = modèle 3D, grille(s) de sol, objets posés. Deux lettres donnent le type.
// WB : un sol ; GC : deux couches au même format ; RD : deux plans par case écrits dans le sol ; NG : aucun sol.
import type { NdsRom } from '../ndsRom'

export const GEN5_LANDS = 'a/0/0/8'
const KINDS = ['WB', 'GC', 'NG', 'RD'] as const
export type Gen5LandKind = (typeof KINDS)[number]

export interface Gen5Prop {
  x: number // unités du jeu, depuis le centre du bloc
  y: number
  z: number
  rotation: number // 65536 = un tour
  id: number
}

export interface Gen5Land {
  kind: Gen5LandKind
  model: Buffer // BMD0
  ground: Buffer[] // sections de sol, brutes (WB et RD : 1, GC : 2, NG : aucune)
  props: Gen5Prop[]
}

function parseProps(b: Buffer): Gen5Prop[] {
  return Array.from({ length: b.readUInt32LE(0) }, (_, i) => {
    const o = 4 + i * 16
    const fx = (k: number): number => b.readInt32LE(o + k) / 4096
    // z du fichier à l'envers du monde (comme les pentes du sol)
    return { x: fx(0), y: fx(4), z: 0 - fx(8), rotation: b.readUInt16LE(o + 12), id: (b[o + 14] << 8) | b[o + 15] }
  })
}

export const gen5LandKind = (b: Buffer): Gen5LandKind => {
  const kind = b.toString('latin1', 0, 2) as Gen5LandKind
  if (!KINDS.includes(kind)) throw new Error(`terrain de type inconnu : ${kind}`)
  return kind
}

export function parseGen5Land(b: Buffer): Gen5Land {
  const kind = gen5LandKind(b)
  const n = b.readUInt16LE(2)
  const sections = Array.from({ length: n }, (_, i) => b.subarray(b.readUInt32LE(4 + i * 4), b.readUInt32LE(8 + i * 4)))
  return { kind, model: sections[0], ground: sections.slice(1, -1), props: parseProps(sections[n - 1]) }
}

export const readGen5Land = (rom: NdsRom, land: number): Gen5Land => {
  const b = rom.narc(GEN5_LANDS)[land]
  if (!b) throw new Error(`terrain absent : ${land}`)
  return parseGen5Land(b)
}

export interface Gen5Cell {
  shape: number // 0 plan, 2 deux triangles
  slope: number
  height: number // indice de hauteur ; forme 2 : indice dans la liste des coupes
  kind: number // comportement (0xFF = aucun)
  flags: number // bit 0 bloquée, 1 eau, 2 rencontres
  diagonal: number
}

export interface Gen5Cut {
  slopes: [number, number]
  heights: [number, number]
}

export interface Gen5Ground {
  width: number // en cases
  height: number
  cells: Gen5Cell[] // rangée par rangée
  cuts: Gen5Cut[]
}

export function parseGen5Ground(b: Buffer): Gen5Ground {
  const width = b.readUInt16LE(0)
  const height = b.readUInt16LE(2)
  const end = 4 + width * height * 8
  if (end > b.length) throw new Error(`sol illisible : ${width} x ${height} cases pour ${b.length} octets`)
  const cells = Array.from({ length: width * height }, (_, i): Gen5Cell => {
    const o = 4 + i * 8
    const v = b.readUInt16LE(o)
    const type = b.readUInt32LE(o + 4)
    return {
      shape: v & 3,
      slope: v >> 2,
      height: b.readUInt16LE(o + 2),
      kind: type & 0xffff,
      flags: (type >>> 16) & 0x7fff,
      diagonal: type >>> 31
    }
  })
  const cuts = Array.from({ length: Math.floor((b.length - end) / 8) }, (_, i): Gen5Cut => {
    const u16 = (k: number): number => b.readUInt16LE(end + i * 8 + k)
    return { slopes: [u16(0) >> 2, u16(2)], heights: [u16(4), u16(6)] }
  })
  return { width, height, cells, cuts }
}

export interface Gen5RdPlane {
  normal: [x: number, y: number, z: number] // longueur 4096, z du fichier (à inverser)
  offset: number // 1/4096 d'unité
}

export interface Gen5RdCell {
  planes: [Gen5RdPlane, Gen5RdPlane]
  kind: number
  flags: number
  diagonal: number // 0 : coupée le long de x + z = 16 ; 1 : le long de x = z
}

export function parseGen5RdGround(b: Buffer): { width: number; height: number; cells: Gen5RdCell[] } {
  const width = b.readUInt16LE(0)
  const height = b.readUInt16LE(2)
  if (4 + width * height * 24 > b.length) throw new Error(`sol illisible : ${width} x ${height} cases pour ${b.length} octets`)
  const cells = Array.from({ length: width * height }, (_, i): Gen5RdCell => {
    const o = 4 + i * 24
    const plane = (k: number): Gen5RdPlane => ({
      normal: [b.readInt16LE(o + k * 6), b.readInt16LE(o + k * 6 + 2), b.readInt16LE(o + k * 6 + 4)],
      offset: b.readInt32LE(o + 12 + k * 4)
    })
    const type = b.readUInt32LE(o + 20)
    return { planes: [plane(0), plane(1)], kind: type & 0xffff, flags: (type >>> 16) & 0x7fff, diagonal: type >>> 31 }
  })
  return { width, height, cells }
}

export interface Gen5Tile {
  blocked: boolean
  kind: number
  flags: number
}

const toTile = (c: { kind: number; flags: number }): Gen5Tile => ({
  blocked: (c.flags & 1) !== 0 || c.kind === 0xff,
  kind: c.kind,
  flags: c.flags
})

/** Les cases de chaque couche, rangée par rangée (NG : aucune couche, GC : 2). */
export function readGen5Layers(rom: NdsRom, land: number): Gen5Tile[][] {
  const l = readGen5Land(rom, land)
  const parse = l.kind === 'RD' ? parseGen5RdGround : parseGen5Ground
  return l.ground.map((b) => parse(b).cells.map(toTile))
}

/** Les cases d'un terrain, comme `readTiles` de Sinnoh, avec les drapeaux en plus. Couche 0 ; sans sol : tout bloqué. */
export function readGen5Tiles(rom: NdsRom, land: number): Gen5Tile[] {
  return readGen5Layers(rom, land)[0] ?? Array.from({ length: 32 * 32 }, () => toTile({ kind: 0xff, flags: 1 }))
}

export function countLandKinds(rom: NdsRom): Record<Gen5LandKind, number> {
  const out: Record<Gen5LandKind, number> = { WB: 0, GC: 0, NG: 0, RD: 0 }
  for (const b of rom.narc(GEN5_LANDS)) out[gen5LandKind(b)]++
  return out
}
