// Dresseurs de l'Arbre Creux (a/2/6/2) : classe, lots et personnage montré.
import type { NdsRom } from '../ndsRom'
import { readUnysSubway } from './unysSubwayData'

export const TREE_TRAINERS = 'a/2/6/2'
const PLAIN_LOOK = 10

/** Classe et lots d'un dresseur de l'arbre (un fichier par dresseur, à partir de 1). */
export function treeFoe(rom: NdsRom, id: number): { cls: number; sets: number[] } | null {
  const f = rom.narc(TREE_TRAINERS)?.[id + 1]
  if (!f || f.length < 4) return null
  return { cls: f.readUInt16LE(0), sets: Array.from({ length: f.readUInt16LE(2) }, (_, i) => f.readUInt16LE(4 + i * 2)) }
}

/** Le personnage montré pour une classe : la table du métro (le jeu a la même pour ses installations). */
export const treeLook = (rom: NdsRom, cls: number): number => readUnysSubway(rom)?.looks.get(cls) ?? PLAIN_LOOK
