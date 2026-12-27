// Acheteurs d'objets : ce que chacun cherche et le prix qu'il en donne (archive a/2/0/5, objet et prix sur 32 bits).
import type { NdsRom } from '../ndsRom'

const ARCHIVE = 'a/2/0/5'
// Groupe d'un script -> fichier, reconnu à ce que ses phrases demandent : ingrédients, minerais, trésors, os, fertilisants
const FILES = [0, 4, 3, 1, 2]

/** [objet, prix, objet, prix...] ; vide pour un groupe inconnu. */
export function readCollector(rom: NdsRom, group: number): number[] {
  const b = rom.narc(ARCHIVE)[FILES[group] ?? -1]
  return b ? Array.from({ length: Math.floor(b.length / 4) }, (_, i) => b.readUInt32LE(i * 4)) : []
}
