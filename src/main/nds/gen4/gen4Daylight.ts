// Teintes de la journée d'une zone de Platine ou HeartGold, tirées de son fichier de lumière (celui qui éclaire le décor à midi).
import type { Daylight } from '../../../shared/daylight'
import { isHgss } from '../hgss/hgssRom'
import type { NdsRom } from '../ndsRom'
import { noonLight, parseLights, shadeVertex, type Light } from './gen4Light'
import { ARCHIVES } from './gen4Maps'

const LIGHTS = 'data/arealight.narc'
// HeartGold : l'octet 7 du réglage de décor choisit un fichier chargé par son nom (0 : lumière fixe, 1 : dehors, 2 : fixe)
const HGSS_FILES = ['data/area01light.txt', 'data/area00light.txt', 'data/dun20_01light.txt']
const GROUND_MASK = 1 // le terrain ne reçoit que la première lumière

/** undefined : lumière constante (intérieurs, grottes). */
export function gen4Daylight(rom: NdsRom, area: number): Daylight | undefined {
  const d = rom.narc(ARCHIVES.area)[area]
  const file = d && (isHgss(rom) ? rom.file(HGSS_FILES[d[7]] ?? HGSS_FILES[1]) : rom.narc(LIGHTS)[d.readUInt16LE(6)])
  if (!file) return undefined
  const all = parseLights(file.toString('latin1'))
  const noon = noonLight(all)
  if (!noon) return undefined
  const ground = (l: Light): number[] => shadeVertex(l, [0, 1, 0], GROUND_MASK)
  const base = ground(noon)
  const out: Daylight = all.map((l) => ({
    until: l.end * 2, // la ROM compte en unités de deux secondes
    tint: ground(l).map((v, k) => Math.round(Math.min(1, base[k] ? v / base[k] : 1) * 1000) / 1000) as [number, number, number]
  }))
  return out.some((s) => s.tint.some((v) => v < 0.99)) ? out : undefined
}
