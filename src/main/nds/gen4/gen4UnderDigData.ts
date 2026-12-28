// Fouille : objets enfouis (module de code), trésor -> objet du Sac (arm9) et phrases, trouvés par leur forme.
import type { DigRecord } from '../../../shared/sinnohUnderDig'
import { readArm9 } from '../ndsIcons'
import { overlayAddress, overlayCount, readOverlay } from '../ndsOverlay'
import type { NdsRom } from '../ndsRom'
import { ARCHIVES } from './gen4Maps'
import { readGen4Text } from './gen4Text'

export const DIG_PARTS = 'data/ug_parts.narc'
const SIZE = 20
const TEXT_UNDER = 634 // banque des phrases du Souterrain (lue dans la ROM française : voir l'essai)
const TEXT_ITEMS = 628 // noms des objets enfouis, au rang de leur numéro

/** Table des objets enfouis : au moins 40 fiches de 20 octets cohérentes à la suite. */
function findRecords(rom: NdsRom): DigRecord[] {
  const files = rom.narc(DIG_PARTS).length
  for (let id = 0; id < overlayCount(rom); id++) {
    const b = readOverlay(rom, id)
    const base = overlayAddress(rom, id)
    const ok = (o: number): boolean => {
      const p = b.readUInt32LE(o)
      const [w, h] = [b[o + 12], b[o + 13]]
      return (p === 0 || (p >= base && p < base + b.length)) && w >= 2 && w <= 12 && h >= 2 && h <= 12 && !(w & 1) && !(h & 1) && b[o + 14] >= 1 && b[o + 14] < 80 && b.readUInt16LE(o + 16) < files && b.readUInt16LE(o + 18) < files
    }
    for (let o = 0; o + SIZE * 40 <= b.length; o += 4) {
      let n = 0
      while (o + (n + 1) * SIZE <= b.length && ok(o + n * SIZE)) n++
      if (n < 40) continue
      return Array.from({ length: n }, (_, k) => {
        const r = o + k * SIZE
        const [w, h, p] = [b[r + 12] >> 1, b[r + 13] >> 1, b.readUInt32LE(r)]
        return {
          id: b[r + 14],
          weights: [0, 1, 2, 3].map((i) => b.readUInt16LE(r + 4 + i * 2)) as DigRecord['weights'],
          w,
          h,
          shape: p ? b.toString('latin1', p - base, p - base + w * h) : null,
          sprite: b.readUInt16LE(r + 16),
          pal: b.readUInt16LE(r + 18)
        }
      })
    }
  }
  throw new Error('table des objets enfouis introuvable')
}

/** Numéros d'objet Platine des trésors 11 à 59 : la table se reconnaît à ses 16 plaques à la suite. */
function findTreasures(rom: NdsRom): number[] {
  const arm = readArm9(rom)
  for (let o = 66; o + 32 <= arm.length; o += 2) {
    let k = 0
    while (k < 16 && arm.readUInt16LE(o + k * 2) === 298 + k) k++
    if (k === 16) return Array.from({ length: 49 }, (_, i) => arm.readUInt16LE(o - 66 + i * 2))
  }
  throw new Error('table des trésors introuvable')
}

export interface DigData {
  records: DigRecord[]
  itemOf: (id: number) => number // numéro Platine (0 : sphère ou rocher)
  name: (id: number) => string
  text: (i: number, vars?: { item?: string; size?: number; count?: number }) => string
}

const clean = (s: string): string => s.replace(/\{ff00:\d+\}|\{\?\d+\}/g, '').replace(/[\r\f]/g, '\n\n').trim()
const cache = new WeakMap<NdsRom, DigData>()

export function digData(rom: NdsRom): DigData {
  let d = cache.get(rom)
  if (d) return d
  const treasures = findTreasures(rom)
  const bank = (n: number): string[] => readGen4Text(rom.narc(ARCHIVES.text)[n])
  const [under, names] = [bank(TEXT_UNDER), bank(TEXT_ITEMS)]
  d = {
    records: findRecords(rom),
    itemOf: (id) => treasures[id - 11] ?? 0,
    name: (id) => clean(names[id] ?? ''),
    text: (i, v = {}) =>
      clean(under[i] ?? '')
        .replace(/\{119:[^}]*\}/, v.item ?? '')
        .replace(/\{133:[^}]*\}/, String(v.size ?? ''))
        .replace(/\{132:[^}]*\}/, String(v.count ?? ''))
  }
  cache.set(rom, d)
  return d
}
