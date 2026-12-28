// Gens de Johto : tailles des Magicarpe, code de M. Primo et confiés de la Pension, lus dans la partie et la ROM.
import type { SaveData } from '@shared/mon'
import { newTrainerId } from '@shared/johtoBlocks'
import { primoCheck, PRIMO_NONE } from '@shared/johtoPrimo'
import { monSize, type SizeStep } from '@shared/sizeRecord'
import { petLook } from './johtoFollower'
import { readGen4DexTexts } from './nds/gen4/gen4Dex'
import { isHgss } from './nds/hgss/hgssRom'
import { overlayCount, readOverlay } from './nds/ndsOverlay'
import type { NdsRom } from './nds/ndsRom'
import { platinumRom } from './sinnohData'
import { writeSave } from './saveStore'

const CODES = 'a/2/1/2' // liste des mots qui servent aux codes (un mot sur 32 bits)

/** Paliers de taille (un module de code) : seize entrées de trois mots (base, pas, début), trouvées par les deux premières. */
export function hgssSizeTable(code: Buffer): SizeStep[] | null {
  const head = [290, 1, 0, 300, 1, 10, 400, 2, 110]
  for (let o = 0; o + 96 <= code.length; o += 2) {
    if (!head.every((n, i) => code.readUInt16LE(o + i * 2) === n)) continue
    return Array.from({ length: 16 }, (_, k) => ({ base: code.readUInt16LE(o + k * 6), step: code.readUInt16LE(o + k * 6 + 2), start: code.readUInt16LE(o + k * 6 + 4) }))
  }
  return null
}

function findTable(rom: NdsRom): SizeStep[] | null {
  for (let i = 0; i < overlayCount(rom); i++) {
    const table = hgssSizeTable(readOverlay(rom, i))
    if (table) return table
  }
  return null
}

export const primoWords = (rom: NdsRom): number[] => {
  const file = rom.narc(CODES)[0]
  return Array.from({ length: file.length / 4 }, (_, i) => file.readUInt32LE(i * 4))
}

const sizes = new WeakMap<NdsRom, { table: SizeStep[]; heights: number[] } | null>()

export async function johtoFolkService(op: string, a: number[], save: SaveData): Promise<number | null> {
  if (op === 'johtodaycaremon') { // espèce + 1000 x forme + 100 000 si femelle + 200 000 si chromatique ; 0 : place vide
    const mon = save.daycare?.mons[a[0]]?.mon
    if (!mon) return 0
    const look = petLook(mon)
    return look.dex + 1000 * (look.form ?? 0) + (look.female ? 100000 : 0) + (look.shiny ? 200000 : 0)
  }
  if (op !== 'johtosize' && op !== 'johtoprimo') return null
  const rom = await platinumRom()
  if (!rom || !isHgss(rom)) return op === 'johtoprimo' ? PRIMO_NONE : 0
  if (op === 'johtosize') { // [espèce, hash] -> millimètres
    if (!sizes.has(rom)) {
      const table = findTable(rom)
      sizes.set(rom, table && { table, heights: readGen4DexTexts(rom).heights })
    }
    const s = sizes.get(rom)
    return s ? monSize(s.table, s.heights[a[0]] ?? 0, a[1]) : 0
  }
  const list = primoWords(rom) // [1 fonds / 2 Oeufs, quatre mots]
  if (save.trainerId === undefined) {
    save.trainerId = newTrainerId() // le même numéro que les autres scripts : tiré une fois, gardé
    await writeSave(save)
  }
  return primoCheck(a[0] === 1 ? 1 : 2, a.slice(1, 5).map((w) => list.indexOf(w)), list.length, save.trainerId)
}
