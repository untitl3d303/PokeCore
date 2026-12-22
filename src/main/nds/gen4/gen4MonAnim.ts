// Réglages de combat de chaque créature (table de 89 octets par espèce) et programmes d'animation,
// lus dans la ROM DS. Le moteur qui les joue : shared/gen4MonAnim.
import { runMonAnim, type MonAnimResult, type MonFrameStep } from '@shared/gen4MonAnim'
import type { NdsRom } from '../ndsRom'
import { findRomFile, SPECIES_COUNT } from './gen4Creatures'

const FACE_SIZE = 43 // cri, programme, attente, 10 étapes de 4 octets
const RECORD = FACE_SIZE * 2 + 3
const STEPS = 10

export interface MonFaceData {
  cryDelay: number
  animation: number
  startDelay: number
  frames: MonFrameStep[]
}

export interface MonBattleData {
  front: MonFaceData
  back: MonFaceData
  /** Hauteur de lévitation de l'adversaire, en pixels (vers le haut). */
  height: number
  shadowX: number
  /** 0 = pas d'ombre, 1 petite, 2 moyenne, 3 grande. */
  shadowSize: number
}

function face(rec: Buffer, at: number): MonFaceData {
  const frames: MonFrameStep[] = []
  for (let i = 0, o = at + 3; i < STEPS; i++, o += 4) frames.push({ sprite: rec.readInt8(o), delay: rec[o + 1], x: rec.readInt8(o + 2) })
  return { cryDelay: rec[at], animation: rec[at + 1], startDelay: rec[at + 2], frames }
}

export function monBattleData(rom: NdsRom, num: number): MonBattleData | null {
  if (!Number.isInteger(num) || num < 1 || num > SPECIES_COUNT) return null
  const table = rom.narc(findRomFile(rom, /\/pl_p[a-z]+_data\.narc$/))[0]
  if (table.length < (num + 1) * RECORD) return null
  const rec = table.subarray(num * RECORD, (num + 1) * RECORD)
  return { front: face(rec, 0), back: face(rec, FACE_SIZE), height: rec.readInt8(86), shadowX: rec.readInt8(87), shadowSize: rec[88] }
}

const scripts = (rom: NdsRom): Buffer[] => rom.narc(findRomFile(rom, /\/pl_p[a-z]+_anm\.narc$/))

export const monAnimCount = (rom: NdsRom): number => scripts(rom).length

/** Programme d'animation n° `id`, en mots de 32 bits. */
export function monAnimScript(rom: NdsRom, id: number): number[] {
  const all = scripts(rom)
  const file = all[id] ?? all[0]
  return Array.from({ length: file.length >> 2 }, (_, i) => file.readInt32LE(i * 4))
}

/** Animation d'entrée d'une créature, image d'écran par image d'écran. */
export function monEntryAnim(rom: NdsRom, num: number, back: boolean): MonAnimResult | null {
  const data = monBattleData(rom, num)
  if (!data) return null
  const f = back ? data.back : data.front
  // Numéro de programme hors archive : le jeu prend le premier, sans attente.
  const known = f.animation < monAnimCount(rom)
  return runMonAnim({ script: monAnimScript(rom, known ? f.animation : 0), startDelay: known ? f.startDelay : 0, frames: f.frames })
}
