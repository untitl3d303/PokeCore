// Dresseurs du combat DS avec leurs animations : adversaires de face, héros et partenaires de dos.
// Cinq fichiers par image : morceaux, palette, découpage, animation, image entière. Contrairement aux
// portraits fixes (gen4Trainers), on assemble ici chaque pose du découpage et on lit les durées.
import { unpacked, type NdsRom } from '../ndsRom'
import { colorize, readNcer, readNcgr, readPalette, renderCell, type NdsImage } from './gen4Gfx'
import { trainerBackCount, trainerClassCount, trainerClassNames } from './gen4Trainers'

/** Toile d'une pose, centrée sur le point de pose : coin = point - 64. */
export const TRAINER_CANVAS = 128
const FILES = 5

export interface AnimFrame {
  pose: number
  /** En images d'écran (60 par seconde). */
  duration: number
  x: number
  y: number
}
export interface AnimSequence {
  frames: AnimFrame[]
  loop: boolean
}
export interface TrainerSprite {
  poses: NdsImage[]
  /** 0 : pose d'attente. 1 : entrée (de face) ou lancer (de dos). Les suivantes : pendant le glissement. */
  sequences: AnimSequence[]
}

/** Séquences d'un fichier d'animation de sprite. */
export function readNanr(blob: Buffer): AnimSequence[] {
  const raw = unpacked(blob)
  if (raw.toString('latin1', 0, 4) !== 'RNAN' || raw.toString('latin1', 16, 20) !== 'KNBA') throw new Error('animation DS invalide')
  const base = 24
  const seqAt = base + raw.readUInt32LE(base + 4)
  const frameAt = base + raw.readUInt32LE(base + 8)
  const dataAt = base + raw.readUInt32LE(base + 12)
  return Array.from({ length: raw.readUInt16LE(base) }, (_, s) => {
    const o = seqAt + s * 16
    const element = raw.readUInt16LE(o + 4)
    const mode = raw.readUInt32LE(o + 8)
    const first = frameAt + raw.readUInt32LE(o + 12)
    const frames = Array.from({ length: raw.readUInt16LE(o) }, (_, k) => {
      const f = first + k * 8
      const d = dataAt + raw.readUInt32LE(f)
      const at = element === 2 ? d + 4 : element === 1 ? d + 12 : 0
      return {
        pose: raw.readUInt16LE(d),
        duration: raw.readUInt16LE(f + 4),
        x: at ? raw.readInt16LE(at) : 0,
        y: at ? raw.readInt16LE(at + 2) : 0
      }
    })
    return { frames, loop: mode === 2 || mode === 4 }
  })
}

function load(arc: Buffer[], n: number): TrainerSprite {
  const { data } = readNcgr(arc[n * FILES])
  const palette = readPalette(arc[n * FILES + 1])
  const ncer = readNcer(arc[n * FILES + 2])
  return {
    poses: ncer.cells.map((_, i) => colorize(renderCell(ncer, i, data, TRAINER_CANVAS, TRAINER_CANVAS), TRAINER_CANVAS, palette)),
    sequences: readNanr(arc[n * FILES + 3])
  }
}

/** Adversaire de face : l'image porte le numéro de la classe du dresseur. null si la classe n'existe pas. */
export function trainerFront(rom: NdsRom, classe: number): TrainerSprite | null {
  if (!Number.isInteger(classe) || classe < 0 || classe >= trainerClassCount(rom)) return null
  return load(rom.narc('poketool/trgra/trfgra.narc'), classe)
}

/** Vue de dos numéro `index` (voir backIndexOfClass). */
export function trainerBack(rom: NdsRom, index: number): TrainerSprite | null {
  if (!Number.isInteger(index) || index < 0 || index >= trainerBackCount(rom)) return null
  return load(rom.narc('poketool/trgra/trbgra.narc'), index)
}

/** Classes qui ont leur propre vue de dos. */
export const TRAINER_CLASS = { hero: 0, heroine: 1, rival: 63, cheryl: 90, mira: 94, oldHero: 103, oldHeroine: 104 } as const

/**
 * Vue de dos d'une classe : 0 héros, 1 héroïne, 2 rival, 3 à 7 les cinq partenaires, 8 et 9 les anciennes
 * tenues. Une autre classe prend le héros ou l'héroïne selon son genre.
 */
export function backIndexOfClass(classe: number, female = false): number {
  if (classe === TRAINER_CLASS.hero || classe === TRAINER_CLASS.heroine) return classe
  if (classe === TRAINER_CLASS.rival) return 2
  if (classe >= TRAINER_CLASS.cheryl && classe <= TRAINER_CLASS.mira) return 3 + classe - TRAINER_CLASS.cheryl
  if (classe === TRAINER_CLASS.oldHero || classe === TRAINER_CLASS.oldHeroine) return 8 + classe - TRAINER_CLASS.oldHero
  return female ? 1 : 0
}

export interface TrainerRow {
  classe: number
  name: string
  /** Numéro de l'image de face. */
  front: number
}

/** Table classe de dresseur -> image, avec le nom lu dans la ROM. */
export function trainerTable(rom: NdsRom): TrainerRow[] {
  return trainerClassNames(rom).map((name, classe) => ({ classe, name, front: classe }))
}
