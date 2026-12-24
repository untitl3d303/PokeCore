// Blocs du Parc Safari : fiches des 24 objets et listes de déblocage (trouvées par leur forme), images depuis les modèles.
import type { BlockKind, UnlockTables } from '../../../shared/johtoBlocks'
import type { DecorPiece } from '../../../shared/johtoDecor'
import { SAFARI_ZONE } from '../../../shared/johtoSafari'
import type { NdsRom } from '../ndsRom'
import { overlayAddress, overlayCount, readOverlay } from '../ndsOverlay'
import { areaOf } from '../gen4/gen4Area'
import { modelName } from '../gen4/gen4TileAnim'
import { blockOf, piece } from './hgssDecor'

const OBJECTS = 24
// les douze premiers objets vont par trois dans les familles 1 à 4, les douze suivants n'en ont pas
const familyAt = (i: number): number => (i < 12 ? Math.floor(i / 3) + 1 : 0)

/** Fiches de 3 octets : modèle ; animé, largeur, hauteur, image selon le sexe ; famille. */
export function findBlockKinds(code: Buffer): BlockKind[] {
  const hits: number[] = []
  for (let at = 0; at + OBJECTS * 3 <= code.length; at++) {
    let ok = true
    for (let i = 0; i < OBJECTS && ok; i++) {
      const flags = code[at + 3 * i + 1]
      const [w, h] = [(flags >> 1) & 7, (flags >> 4) & 7]
      ok = code[at + 3 * i + 2] === familyAt(i) && (w === 1 || w === 2) && (h === 1 || h === 2)
    }
    if (ok) hits.push(at)
  }
  if (hits.length !== 1) throw new Error(`Blocs du Parc Safari : ${hits.length} tables possibles`)
  return Array.from({ length: OBJECTS }, (_, i) => {
    const [model, flags, family] = code.subarray(hits[0] + 3 * i, hits[0] + 3 * i + 3)
    return { model, animated: (flags & 1) !== 0, w: (flags >> 1) & 7, h: (flags >> 4) & 7, gendered: flags >> 7 === 1, family }
  })
}

const isOrder = (b: Buffer, at: number): boolean =>
  Array.from({ length: 10 }, (_, r) => b.subarray(at + 4 * r, at + 4 * r + 4)).every((row) => row.every((v) => v < 4) && new Set(row).size === 4)

/** Dix ordres des quatre listes, précédés (dans le même module) des quatre couples (6, adresse de la liste). */
export function findUnlockTables(code: Buffer, base: number): UnlockTables | null {
  for (let pairs = 0; pairs + 72 <= code.length; pairs += 4) {
    if (![0, 1, 2, 3].every((i) => code.readUInt32LE(pairs + 8 * i) === 6)) continue
    const at = [0, 1, 2, 3].map((i) => code.readUInt32LE(pairs + 8 * i + 4) - base)
    if (!at.every((p) => p >= 0 && p + 6 <= code.length) || !isOrder(code, pairs + 32)) continue
    const lists = at.map((p) => [...code.subarray(p, p + 6)])
    if (new Set(lists.flat()).size !== OBJECTS || lists.flat().some((v) => v >= OBJECTS)) continue
    return { lists, order: Array.from({ length: 10 }, (_, r) => [...code.subarray(pairs + 32 + 4 * r, pairs + 36 + 4 * r)]) }
  }
  return null
}

const tables = new WeakMap<NdsRom, { kinds: BlockKind[]; unlock: UnlockTables }>()

export function johtoBlockTables(rom: NdsRom): { kinds: BlockKind[]; unlock: UnlockTables } {
  let found = tables.get(rom)
  if (found) return found
  const header = rom.read(0, 0x200)
  const kinds = findBlockKinds(rom.read(header.readUInt32LE(0x20), header.readUInt32LE(0x2c)))
  for (let id = 0; id < overlayCount(rom) && !found; id++) {
    const unlock = findUnlockTables(readOverlay(rom, id), overlayAddress(rom, id))
    if (unlock) found = { kinds, unlock }
  }
  if (!found) throw new Error('Blocs du Parc Safari : listes de déblocage introuvables')
  tables.set(rom, found)
  return found
}

const pieces = new WeakMap<NdsRom, Map<string, DecorPiece | undefined>>()

/** Image d'un Bloc et le nom du modèle dessiné. */
export function johtoBlockImage(rom: NdsRom, object: number, girl: boolean): { name: string; image: DecorPiece | undefined } {
  const kind = johtoBlockTables(rom).kinds[object]
  const b = blockOf(rom, SAFARI_ZONE)
  const id = kind.model + (kind.gendered && girl ? 1 : 0)
  const name = modelName(rom.narc(areaOf(rom, b.area).build)[id])
  if (!name.startsWith('saf_')) throw new Error(`Bloc ${object} : modèle inattendu « ${name} »`)
  let cache = pieces.get(rom)
  if (!cache) pieces.set(rom, (cache = new Map()))
  if (!cache.has(name)) cache.set(name, piece(rom, b, id))
  return { name, image: cache.get(name) }
}
