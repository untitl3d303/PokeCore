// HeartGold : un coup de boule dans un arbre (cases lues dans la ROM) fait-il tomber une créature ?
import type { SaveData } from '@shared/mon'
import { sinnohZone } from '@shared/sinnoh'
import { johtoTreeKinds, johtoZoneTrees as trees, type TreeKinds } from './nds/hgss/johtoHeadbuttRom'
import type { Headbutt, HeadbuttSlot } from './nds/hgss/hgssWild'
import { readZoneHeaders } from './nds/gen4/gen4Maps'
import { readZone } from './nds/gen4/gen4Zone'
import type { NdsRom } from './nds/ndsRom'
import { writeSave } from './saveStore'
import { platinumRom } from './sinnohData'

// chances des six places d'un groupe, en centièmes (supposées)
const ODDS = [50, 15, 15, 10, 5, 5]

/** Groupe de l'arbre visé (repère de la matrice) ; null : rien à en faire tomber. */
export function johtoTreeSlots(t: Headbutt, kinds: TreeKinds | null, trainerId: number, x: number, z: number): HeadbuttSlot[] | null {
  const holds = (list: { x: number; z: number }[]): boolean => list.some((p) => p.x === x && p.z === z)
  if (t.secretTrees.some(holds)) return t.special
  const i = t.trees.findIndex(holds)
  if (i < 0) return null
  const count = t.trees.length
  if (!kinds) return t.common // tableaux introuvables : tous les arbres sont ordinaires
  const width = Math.min(5, count)
  const kind = kinds[width][trainerId % 10][width === 1 ? 0 : i % width]
  return kind < 0 ? null : kind === 0 ? t.common : t.rare
}

let fallen: { species: number; level: number } | null = null // ce qui vient de tomber, en attente de son combat

/** Ce combat vient-il d'un arbre ? (Nuzlocke : c'est la rencontre de la zone, pas un combat de scénario) */
export function fromTree(species: number, level: number): boolean {
  const hit = fallen?.species === species && fallen.level === level
  fallen = null
  return hit
}

/** a = [groupe, carte, x, y] ; rend espèce * 256 + niveau, 0 = rien. */
export async function johtoHeadbuttTree(save: SaveData, a: number[], rnd: () => number = Math.random): Promise<number> {
  const rom = await platinumRom()
  if (!rom) return 0
  const zone = sinnohZone(a[0], a[1])
  const t = trees(rom, zone)
  const header = readZoneHeaders(rom)[zone]
  if (!t || !header) return 0
  if (save.trainerId === undefined) {
    save.trainerId = Math.floor(rnd() * 0x10000)
    await writeSave(save)
  }
  const origin = readZone(rom, header)
  const slots = johtoTreeSlots(t, johtoTreeKinds(rom), save.trainerId, origin.originX + a[2], origin.originZ + a[3])
  if (!slots) return 0
  let roll = rnd() * 100
  const slot = slots[Math.max(0, ODDS.findIndex((n) => (roll -= n) < 0))]
  if (!slot?.species) return 0
  fallen = { species: slot.species, level: slot.min + Math.floor(rnd() * (Math.max(slot.min, slot.max) - slot.min + 1)) }
  return fallen.species * 256 + fallen.level
}
