// HeartGold : case de départ d'une nouvelle partie et plages des scripts communs (tables du code principal,
// retrouvées par leur forme). `rom` = la vue rendue par asGen4.
import type { NdsRom } from '../ndsRom'
import { ARCHIVES, readMatrix, readZoneHeaders } from '../gen4/gen4Maps'
import { readGen4Text } from '../gen4/gen4Text'
import { readZone } from '../gen4/gen4Zone'
import type { ScriptRange } from '../gen4/gen4ScriptRanges'

const mainCode = (rom: NdsRom): Buffer => {
  const h = rom.read(0x20, 0x10)
  return rom.read(h.readUInt32LE(0), h.readUInt32LE(12))
}

const NO_WARP = -1
const RECORD = 20 // zone, porte, x, z, direction (cinq mots de 32 bits)

export interface HgssStart {
  zone: number // la chambre
  x: number
  y: number
  home: { zone: number; x: number; y: number } // devant la maison, compté depuis le coin de la ville
}

/** Deux fiches de lieu qui se suivent : la chambre, puis devant la maison (une zone de la grande matrice). */
export function hgssNewStart(rom: NdsRom): HgssStart {
  const code = mainCode(rom)
  const zones = readZoneHeaders(rom)
  const found: HgssStart[] = []
  for (let o = 0; o + 2 * RECORD <= code.length; o += 4) {
    const w = (k: number): number => code.readInt32LE(o + k * 4)
    if (w(1) !== NO_WARP || w(6) !== NO_WARP) continue
    const [room, out] = [zones[w(0)], zones[w(5)]]
    if (!room || !out || w(4) < 0 || w(4) > 3 || w(9) < 0 || w(9) > 3 || room.matrix === 0 || room.place !== out.place) continue
    const m = readMatrix(rom, out.matrix)
    if (m.zones?.[Math.floor(w(8) / 32) * m.width + Math.floor(w(7) / 32)] !== out.id) continue
    if (w(2) >= 0 && w(2) < 32 && w(3) >= 0 && w(3) < 32) {
      const town = readZone(rom, out)
      found.push({ zone: room.id, x: w(2), y: w(3), home: { zone: out.id, x: w(7) - town.originX, y: w(8) - town.originZ } })
    }
  }
  if (found.length !== 1) throw new Error(`case de départ : ${found.length} candidates au lieu d'une`)
  return found[0]
}

const INTRO_LINES = 63 // répliques du discours d'ouverture
const GENDER = 37 // « garçon ou fille ? », suivie des deux confirmations

/** Toutes les répliques du discours d'ouverture ; null si la banque n'est pas reconnue. */
export function hgssIntroTexts(rom: NdsRom): string[] | null {
  const found = rom.narc(ARCHIVES.text).flatMap((bank) => {
    if (bank.readUInt16LE(0) !== INTRO_LINES) return []
    const t = readGen4Text(bank)
    return t.slice(GENDER, GENDER + 3).every((s) => s.includes('?')) ? [t] : []
  })
  return found.length === 1 ? found[0] : null
}

/** La question du professeur, texte brut de la ROM. */
export const hgssGenderLine = (rom: NdsRom): string | null => hgssIntroTexts(rom)?.[GENDER] ?? null

const RANGE = 6 // premier numéro, fichier de scripts, banque de texte (u16)
const MIN_RANGES = 25

/** Plages des scripts communs, du plus grand seuil au plus petit. Platine les a dans son code, HeartGold dans une table. */
export function hgssScriptRanges(rom: NdsRom): ScriptRange[] {
  const code = mainCode(rom)
  const files = rom.narc(ARCHIVES.scripts).length
  const banks = rom.narc(ARCHIVES.text).length
  const found: ScriptRange[][] = []
  for (let start = 0; start + RANGE <= code.length; start += 2) {
    const list: ScriptRange[] = []
    for (let o = start; o + RANGE <= code.length; o += RANGE) {
      const [from, file, bank] = [0, 2, 4].map((k) => code.readUInt16LE(o + k))
      if (from < 2000 || from > 20000 || file >= files || bank >= banks || (list.length && from >= list[list.length - 1].from)) break
      list.push({ from, file, bank })
    }
    if (list.length >= MIN_RANGES) {
      found.push(list)
      start += list.length * RANGE - 2
    }
  }
  if (found.length !== 1) throw new Error(`plages de scripts : ${found.length} candidates au lieu d'une`)
  return found[0]
}
