// Début d'une nouvelle partie de Platine : la case de la chambre (code principal) et le nom proposé pour le rival (textes).
import type { NdsRom } from '../ndsRom'
import { isHgss } from '../hgss/hgssRom'
import { hgssGenderLine } from '../hgss/hgssStart'
import { SINNOH_HOME_ZONE } from '../../../shared/sinnoh'
import { ARCHIVES, readZoneHeaders } from './gen4Maps'
import { readGen4Text } from './gen4Text'
import { readZone } from './gen4Zone'
import { engineText } from './gen4ScriptText'

const NO_WARP = -1
const RECORD = 20 // zone, porte, x, z, direction (cinq mots de 32 bits)
const INTRO_LINES = 45 // répliques du discours d'ouverture
const RIVAL_LINE = 37 // premier nom proposé pour le rival, juste après « nouveau nom »
const GENDER_LINE = 21 // « garçon ou fille ? »

/** Deux fiches de lieu qui se suivent : le départ (une pièce) puis le premier retour, dans la ville de départ. */
export function sinnohNewStart(rom: NdsRom): { zone: number; x: number; y: number } {
  const h = rom.read(0x20, 0x10)
  const code = rom.read(h.readUInt32LE(0), h.readUInt32LE(12))
  const zones = readZoneHeaders(rom)
  const found: { zone: number; x: number; z: number }[] = []
  for (let o = 0; o + 2 * RECORD <= code.length; o += 4) {
    const w = (k: number): number => code.readInt32LE(o + k * 4)
    if (w(1) !== NO_WARP || w(6) !== NO_WARP || w(5) !== SINNOH_HOME_ZONE) continue
    const [zone, x, z] = [w(0), w(2), w(3)]
    if (zone > 0 && zone < zones.length && x >= 0 && x < 32 && z >= 0 && z < 32 && w(4) >= 0 && w(4) < 4 && w(9) >= 0 && w(9) < 4) found.push({ zone, x, z })
  }
  if (found.length !== 1) throw new Error(`case de départ : ${found.length} candidates au lieu d'une`)
  const map = readZone(rom, zones[found[0].zone])
  return { zone: found[0].zone, x: found[0].x - map.originX, y: found[0].z - map.originZ }
}

// La banque du discours d'ouverture : autant de répliques, et les noms proposés pour le rival à la fin.
function introLines(rom: NdsRom): string[] | null {
  const found = rom.narc(ARCHIVES.text).flatMap((bank) => {
    if (bank.readUInt16LE(0) !== INTRO_LINES) return []
    const t = readGen4Text(bank)
    return t.slice(RIVAL_LINE).every((s) => /^\p{Lu}[\p{L}-]{1,9}$/u.test(s)) ? [t] : []
  })
  return found.length === 1 ? found[0] : null
}

/** Toutes les répliques du discours d'ouverture de Platine (pour la scène). */
export const sinnohIntroLines = (rom: NdsRom): string[] | null => (isHgss(rom) ? null : introLines(rom))

/** Nom proposé en premier pour le rival ; null si le discours d'ouverture n'est pas reconnu. */
export const sinnohRivalName = (rom: NdsRom): string | null => introLines(rom)?.[RIVAL_LINE] ?? null

/** La question « garçon ou fille » du professeur, au format du moteur. */
export function sinnohGenderQuestion(rom: NdsRom): string | null {
  if (isHgss(rom)) {
    const line = hgssGenderLine(rom)
    return line ? engineText(line) : null
  }
  const line = introLines(rom)?.[GENDER_LINE]
  return line ? engineText(line) : null
}
