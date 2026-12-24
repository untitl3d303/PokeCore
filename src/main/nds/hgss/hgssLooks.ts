// Apparences du monde de HeartGold : la table « numéro d'apparence -> fichier de planche » est dans un module de code,
// en fiches de 6 octets {apparence, fichier, réglages} terminées par 0xFFFF. Trouvée par sa forme, jamais par adresse.
// Les planches se lisent ensuite comme celles de Platine (overworldImages sur la vue asGen4).
import { overlayCount, readOverlay } from '../ndsOverlay'
import type { NdsRom } from '../ndsRom'
import { MMODEL } from '../gen4/gen4Overworld'

const END = 0xffff
const SIZE = 6
const MIN_ENTRIES = 200
const MAX_ID = 0x4000

export interface HgssLook {
  file: number // planche dans data/mmodel
  flags: number // réglages non établis (taille, ombre... : supposé)
}

/** La plus longue suite valide qui commence par l'apparence 0 (le héros). */
export function findHgssLookTable(code: Buffer, files: number): Map<number, HgssLook> {
  let best = new Map<number, HgssLook>()
  for (let start = 0; start + SIZE <= code.length; start += 2) {
    if (code.readUInt16LE(start) !== 0 || code.readUInt16LE(start + 2) >= files) continue
    const found = new Map<number, HgssLook>()
    for (let p = start; p + SIZE <= code.length; p += SIZE) {
      const id = code.readUInt16LE(p)
      if (id === END) {
        if (found.size >= MIN_ENTRIES && found.size > best.size) best = found
        break
      }
      const file = code.readUInt16LE(p + 2)
      if (id >= MAX_ID || file >= files) break
      found.set(id, { file, flags: code.readUInt16LE(p + 4) }) // les zéros d'avant la table donnent un faux 0 : la vraie fiche, plus loin, le remplace
    }
  }
  return best
}

const tables = new WeakMap<NdsRom, Map<number, HgssLook>>()

/** `rom` = la vue rendue par asGen4. */
export function hgssLookTable(rom: NdsRom): Map<number, HgssLook> {
  let t = tables.get(rom)
  if (t) return t
  const files = rom.narc(MMODEL).length
  for (let i = 0; i < overlayCount(rom) && !t?.size; i++) t = findHgssLookTable(readOverlay(rom, i), files)
  if (!t?.size) throw new Error('table des apparences introuvable')
  tables.set(rom, t)
  return t
}
