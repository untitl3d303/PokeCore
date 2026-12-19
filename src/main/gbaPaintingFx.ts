// Concours (Émeraude) : effet de peinture d'un tableau, calculé par la fonction du jeu elle-même (émulateur Thumb), pas par un port.
// La fonction se retrouve dans le code voisin de la fenêtre de légende (voir gbaContestPainting.ts) : c'est la seule qui lit 4 variables du
// fichier (contexte, pixels, palette, gagnant), pose l'adresse 0x06010000 (images d'objets) puis fait 3 appels (effets, quantification,
// conversion) suivis d'une copie de 256 couleurs vers la palette des objets.
// Entrée : 64 x 64 pixels 15 bits (0x8000 = transparent) ; sortie : image de 64 x 64 en 8 bits (tuiles de 8 x 8) + palette de 256 couleurs.
import { romLiterals, thumbCalls } from '@shared/romScan'
import { Cpu, Memory } from '@shared/thumb'
import type { Reader } from './gbaMaps'
import { engineOf } from './gbaMaps'
import { paintingFuncs } from './gbaContestPainting'

export const PAINT_SIZE = 64
const OBJ_VRAM = 0x06010000

export interface PaintingFx {
  fn: number
  pixelsVar: number // variable du jeu : pointeur vers le canevas
  palVar: number // variable : pointeur vers la palette de travail
  winnerVar: number // variable : pointeur vers le gagnant (octet de personnalité en tête)
}

export function findPaintingFx(r: Reader): PaintingFx | null {
  if (engineOf(r) !== 'emerald') return null
  for (const fn of paintingFuncs(r)) {
    const lits = romLiterals(r.rom, fn, 400)
    if (!lits.includes(OBJ_VRAM)) continue
    const calls = thumbCalls(r.rom, fn, 700).calls
    const last = calls[3]
    if (calls.length !== 4 || last.args[1] !== 0x100 || last.args[2] !== 0x200) continue
    const iw = lits.filter((v) => v >>> 24 === 3)
    if (iw.length < 4) continue
    // ordre des lectures : contexte, pixels, palette, gagnant
    return { fn, pixelsVar: iw[1], palVar: iw[2], winnerVar: iw[3] }
  }
  return null
}

// Effets des catégories (Sang-froid, Beauté, Grâce, Intelligence, Robustesse) : numéros de la table de choix de la fonction
export const CATEGORY_EFFECT = [9, 13, 2, 36, 6] as const

export interface Painted {
  rgba: Uint8ClampedArray // 64 x 64
}

// pixels : 4096 valeurs 15 bits (0x8000 = transparent) ; personality : 0-255
export function paintMon(r: Reader, fx: PaintingFx, effect: number, pixels: Uint16Array, personality: number): Painted | null {
  const mem = new Memory(r.rom)
  const canvas = 0x02000000
  const palette = 0x02002000
  const winner = 0x02002400
  for (let i = 0; i < pixels.length; i++) mem.w16(canvas + i * 2, pixels[i])
  mem.w32(fx.pixelsVar, canvas)
  mem.w32(fx.palVar, palette)
  mem.w32(fx.winnerVar, winner)
  mem.w32(winner, personality & 0xff)
  const cpu = new Cpu(mem)
  try {
    cpu.call(fx.fn, [effect], 60_000_000)
  } catch {
    return null
  }
  const rgba = new Uint8ClampedArray(PAINT_SIZE * PAINT_SIZE * 4)
  for (let y = 0; y < PAINT_SIZE; y++)
    for (let x = 0; x < PAINT_SIZE; x++) {
      const tile = (y >> 3) * 8 + (x >> 3)
      const ci = mem.vram[OBJ_VRAM - 0x06000000 + tile * 64 + (y & 7) * 8 + (x & 7)]
      if (ci === 0) continue
      const c = mem.r16(palette + ci * 2)
      const o = (y * PAINT_SIZE + x) * 4
      rgba[o] = ((c & 31) * 255) / 31
      rgba[o + 1] = (((c >> 5) & 31) * 255) / 31
      rgba[o + 2] = (((c >> 10) & 31) * 255) / 31
      rgba[o + 3] = 255
    }
  return { rgba }
}

// Pixels 15 bits d'une image RGBA 64 x 64 (transparent si alpha < 128)
export function pixelsOf(rgba: ArrayLike<number>): Uint16Array {
  const out = new Uint16Array(PAINT_SIZE * PAINT_SIZE)
  for (let i = 0; i < out.length; i++) out[i] = rgba[i * 4 + 3] < 128 ? 0x8000 : (rgba[i * 4] >> 3) | ((rgba[i * 4 + 1] >> 3) << 5) | ((rgba[i * 4 + 2] >> 3) << 10)
  return out
}
