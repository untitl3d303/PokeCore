// À Unys, les évolutions qui demandent un objet ou un partenaire suivent la table de la ROM Blanc 2 : ailleurs elles
// sont remplacées faute d'objet sur GBA. Les autres méthodes gardent la règle habituelle (evolve.ts).
import { itemFromUnys } from '@shared/unysItems'
import type { EvoOption } from './evolve'
import { readNdsEvolutions, type NdsEvolution } from './nds/ndsSpecies'
import type { NdsRom } from './nds/ndsRom'
import { isUnys } from './sinnohPlay'

// Méthodes de la ROM (vérifiées sur ses paramètres : noms d'objets et numéros d'espèce).
const TRADE_HELD = 6
const STONE = [8, 17, 18] // pierre ; 17 et 18 : mâle ou femelle seulement
const HELD_DAY = 19
const HELD_NIGHT = 20
const PARTNER = 22

let table: NdsEvolution[][] = []

/** Lue avec les noms, avant tout calcul d'évolution. */
export function primeUnysEvolutions(rom: NdsRom): void {
  table = readNdsEvolutions(rom)
}

export function unysEvoOption(from: number, to: number, id: string): EvoOption | undefined {
  if (!isUnys()) return undefined
  for (const e of table[from] ?? []) {
    if (e.target !== to) continue
    if (e.method === TRADE_HELD) return { to: id, kind: 'trade', held: itemFromUnys(e.param) }
    if (STONE.includes(e.method)) return { to: id, kind: 'stone', item: itemFromUnys(e.param) }
    if (e.method === HELD_DAY || e.method === HELD_NIGHT) return { to: id, kind: 'level', level: 1, held: itemFromUnys(e.param), when: e.method === HELD_DAY ? 'day' : 'night' }
    if (e.method === PARTNER) return { to: id, kind: 'level', level: 1, partner: e.param }
  }
  return undefined
}
