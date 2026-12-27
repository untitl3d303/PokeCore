// Rails de 5e génération (lieux sans cases) : les points, les lignes, leurs sols et les caméras d'un fichier de rails.
import type { NdsRom } from '../ndsRom'

const RAILS = 'a/0/7/8'
const MAPS = 'a/1/1/0' // carte de rails -> fichier de rails
const POINT = 0x70
const CAMERA = 0x24
const FX = 4096

export interface Gen5RailCamera {
  kind: number // 1 angles et distance, 3 œil et cible fixes, 5 et 6 tourne autour d'une cible, 17 comme 1 avec décalage
  params: number[]
}
export interface Gen5RailPoint {
  x: number // unités du jeu, depuis le coin nord-ouest de la matrice
  y: number
  z: number
  camera: number
}
export interface Gen5RailFile {
  points: Gen5RailPoint[]
  cameras: Gen5RailCamera[]
}

export function readGen5RailFile(rom: NdsRom, rail: number): Gen5RailFile {
  const b = rom.narc(RAILS)[rom.narc(MAPS)[rail].readUInt16LE(0)]
  if (b.toString('latin1', 0, 2) !== 'RL') throw new Error(`rails illisibles : carte ${rail}`)
  const [, points, lines, cameras, curves] = Array.from({ length: 6 }, (_, i) => b.readUInt32LE(4 + i * 4))
  const list = <T>(from: number, to: number, size: number, read: (o: number) => T): T[] =>
    Array.from({ length: (to - from) / size }, (_, i) => read(from + i * size))
  return {
    points: list(points, lines, POINT, (o) => ({
      x: b.readInt32LE(o + 48) / FX,
      y: b.readInt32LE(o + 52) / FX,
      z: b.readInt32LE(o + 56) / FX,
      camera: b.readUInt32LE(o + 60)
    })),
    cameras: list(cameras, curves, CAMERA, (o) => ({
      kind: b.readUInt32LE(o),
      params: Array.from({ length: 8 }, (_, i) => b.readInt32LE(o + 4 + i * 4))
    }))
  }
}

export type V3 = [number, number, number]
export interface Gen5RailLine {
  from: number // points
  to: number
  dir: number // nom du sens de la marche : 1 haut, 2 droite, 3 bas, 4 gauche
  length: number // en cases
  camera: number // 0xffffffff : aucune
  curve: { kind: number; center: V3 } | null // 1 arc à plat, 2 arc dans l'espace
  width: number
  rows: number
  tiles: number[] // rangée par rangée : genre, et drapeaux dans les 16 bits du haut
}
export interface Gen5RailLines {
  points: V3[]
  lines: Gen5RailLine[]
}

const LINE = 0x48
const CURVE = 0x24
const NONE = 0xffff

/** Lignes et sols. Les sols sont dans la seconde moitié de l'archive, même rang que le fichier de rails. */
export function readGen5RailLines(rom: NdsRom, rail: number): Gen5RailLines {
  const files = rom.narc(RAILS)
  const file = rom.narc(MAPS)[rail].readUInt16LE(0)
  const [b, t] = [files[file], files[file + files.length / 2]]
  const [, , lines, cameras, curves] = Array.from({ length: 6 }, (_, i) => b.readUInt32LE(4 + i * 4))
  if (t.readUInt32LE(0) !== (cameras - lines) / LINE) throw new Error(`sols de rails illisibles : carte ${rail}`)
  let p = 4
  const out = Array.from({ length: (cameras - lines) / LINE }, (_, i): Gen5RailLine => {
    const o = lines + i * LINE
    const curve = b.readUInt32LE(o + 12)
    const c = curves + curve * CURVE
    const kind = curve === NONE ? 0 : b.readUInt32LE(c)
    const [width, rows] = [t.readUInt16LE(p), t.readUInt16LE(p + 2)]
    const tiles = Array.from({ length: width * rows }, (_, k) => t.readUInt32LE(p + 4 + k * 4))
    p += 4 + tiles.length * 4
    return {
      from: b.readUInt32LE(o), to: b.readUInt32LE(o + 4), dir: b.readUInt32LE(o + 8), camera: b.readUInt32LE(o + 16), length: b.readUInt32LE(o + 20),
      curve: kind ? { kind, center: [b.readInt32LE(c + 4) / FX, b.readInt32LE(c + 8) / FX, b.readInt32LE(c + 12) / FX] } : null,
      width, rows, tiles
    }
  })
  if (p !== t.length) throw new Error(`sols de rails : ${t.length - p} octets en trop, carte ${rail}`)
  return { points: readGen5RailFile(rom, rail).points.map((q): V3 => [q.x, q.y, q.z]), lines: out }
}
