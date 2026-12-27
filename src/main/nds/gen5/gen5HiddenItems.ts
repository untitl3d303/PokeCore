// Table des objets cachés de Blanc 2, retrouvée par sa forme dans le code : une fiche de 10 octets par objet
// (rang, dehors, revient, zone, x, z), dans l'ordre des scripts. « Revient » : le jeu peut le remettre un autre jour.
import type { NdsRom } from '../ndsRom'
import { readArm9 } from '../ndsIcons'
import { overlayCount, readOverlay } from '../ndsOverlay'

const ENTRY = 10
const LEAST = 100 // une suite de rangs plus courte est un hasard
const ZONES = 615

export interface Gen5HiddenItem {
  respawns: boolean
  zone: number
  x: number
  z: number
}

export function hiddenItemsIn(b: Buffer): Gen5HiddenItem[][] {
  const found: Gen5HiddenItem[][] = []
  for (let start = 0; start + ENTRY * LEAST <= b.length; start += 2) {
    const list: Gen5HiddenItem[] = []
    for (let o = start; o + ENTRY <= b.length && b.readUInt16LE(o) === list.length && b[o + 2] <= 1 && b[o + 3] <= 1 && b.readUInt16LE(o + 4) < ZONES; o += ENTRY)
      list.push({ respawns: b[o + 3] === 1, zone: b.readUInt16LE(o + 4), x: b.readUInt16LE(o + 6), z: b.readUInt16LE(o + 8) })
    if (list.length >= LEAST) found.push(list)
  }
  return found
}

const cache = new WeakMap<NdsRom, Gen5HiddenItem[]>()

export function readGen5HiddenItems(rom: NdsRom): Gen5HiddenItem[] {
  let got = cache.get(rom)
  if (got) return got
  const hits = hiddenItemsIn(readArm9(rom))
  for (let i = 0; i < overlayCount(rom); i++) hits.push(...hiddenItemsIn(readOverlay(rom, i)))
  if (hits.length !== 1) throw new Error(`objets cachés : ${hits.length} tables au lieu d'une`)
  cache.set(rom, (got = hits[0]))
  return got
}
