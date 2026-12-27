// Images de Sinnoh tirées de la ROM Platine pour les écrans qui lisaient le cache d'une ROM GBA.
// Chaque fonction rend null quand la ROM ne l'a pas : l'écran garde alors son repli.
import { sinnohStepFx } from '../nds/gen4/gen4StepFx'
import type { EndingView } from '../../shared/ending'
import type { FieldFxMeta } from '../../shared/fieldFx'
import { JOHTO_BGM } from '../../shared/johtoSongs'
import type { WeatherPayload } from '../../shared/weather'
import { readGen4Badge } from '../nds/gen4/gen4Badges'
import { readGen4Band } from '../nds/gen4/gen4Band'
import { readGen4Egg } from '../nds/gen4/gen4Egg'
import { readGen4Credits, readGen4EndingViews } from '../nds/gen4/gen4Ending'
import { openGen4Sound } from '../nds/gen4/gen4Sound'
import { pngUrl } from '../nds/gen4/gen4UiGfx'
import { gen4Fog, readGen4Weather } from '../nds/gen4/gen4Weather'
import type { NdsRom } from '../nds/ndsRom'
import { readHgssBadge } from '../nds/hgss/hgssBadges'
import { hgssCredits, hgssEndingViews } from '../nds/hgss/hgssEnding'
import { isHgss } from '../nds/hgss/hgssRom'
import { readHgssWeather } from '../nds/hgss/hgssWeather'
import { platinumRom } from '../sinnohData'
import { backStrip, sinnohAllyBack } from '../sinnohPartnerData'
import { sinnohGirl } from '../sinnohPlay'

const HERO = [613, 616] // fiches qui portent la classe du héros et de l'héroïne (vues de dos)

/** Noms des sons de la ROM, dans l'ordre de l'archive. */
const soundNames = (rom: NdsRom): string[] => openGen4Sound(rom)?.names ?? []

/** Vue de dos du joueur : bande de cinq poses (PNG base64). */
export async function sinnohHeroBack(): Promise<string | null> {
  const rom = await platinumRom()
  if (rom && isHgss(rom)) return backStrip(rom, sinnohGirl() ? 1 : 0) // images 0 et 1 : héros et héroïne
  return rom ? sinnohAllyBack(rom, HERO[sinnohGirl() ? 1 : 0]) : null
}

export async function sinnohBadge(n: number): Promise<string | null> {
  const rom = await platinumRom()
  if (!rom || !Number.isInteger(n) || n < 0) return null
  if (isHgss(rom)) return n < 16 ? pngUrl(readHgssBadge(rom, n)) : null
  return n < 8 ? pngUrl(readGen4Badge(rom, n)) : null
}

/** Images de l'écran d'éclosion (oeuf et éclats) ; l'image de l'oeuf de secours reste celle des créatures. */
export async function sinnohEggGfx(): Promise<{ hatch: string | null; shard: string | null }> {
  const rom = await platinumRom()
  if (!rom) return { hatch: null, shard: null }
  const { egg, shards } = readGen4Egg(rom)
  return { hatch: pngUrl(egg), shard: pngUrl(shards) }
}

/** Effets sous les pieds (herbes, sable, eau...) : images de Platine. */
export async function sinnohStepImages(): Promise<ReturnType<typeof sinnohStepFx> | null> {
  const rom = await platinumRom()
  return rom ? sinnohStepFx(rom) : null
}

export async function sinnohWeather(): Promise<WeatherPayload | null> {
  const rom = await platinumRom()
  if (rom && isHgss(rom)) return readHgssWeather(rom)
  return rom ? { data: readGen4Weather(rom), fog: gen4Fog(rom) } : null
}

/** Fin du jeu à Sinnoh : musiques, pages du générique et vues de Bonaugure de la ROM. */
export async function sinnohEnding(player: string): Promise<EndingView | null> {
  const rom = await platinumRom()
  if (!rom) return null
  const names = soundNames(rom)
  const song = (name: string): number | null => (names.includes(name) ? names.indexOf(name) : null)
  return {
    hofSong: song(isHgss(rom) ? JOHTO_BGM.hallOfFame : 'SEQ_BLD_EV_DENDO2'),
    creditsSong: song(isHgss(rom) ? JOHTO_BGM.ending : 'SEQ_BLD_ENDING'),
    credits: isHgss(rom) ? hgssCredits(rom) : readGen4Credits(rom),
    images: (isHgss(rom) ? hgssEndingViews(rom) : readGen4EndingViews(rom, sinnohGirl())).map(pngUrl),
    starters: [],
    player: player || (sinnohGirl() ? 'Aurore' : 'Louka')
  }
}

/** Pêche de Platine et HeartGold : bruit de la canne et du « ! ». */
export async function dsFishSounds(): Promise<{ castSe: number; noticeSe: number } | null> {
  const rom = await platinumRom()
  if (!rom) return null
  const names = soundNames(rom)
  return { castSe: names.indexOf('SEQ_SE_DP_FW104'), noticeSe: names.indexOf('SEQ_SE_DP_DECIDE') }
}

/** Effets des CS à Sinnoh : bandeau et bruits de Coupe et d'Éclate-Roc de Platine (numéros = place dans son archive son). */
export async function sinnohFieldFx(): Promise<{ meta: FieldFxMeta; band: string } | null> {
  const rom = await platinumRom()
  if (!rom) return null
  const names = soundNames(rom)
  const se = (name: string): number | null => (names.includes(name) ? names.indexOf(name) : null)
  return {
    meta: { cutSe: se('SEQ_SE_DP_FW015'), smashSe: se('SEQ_SE_DP_FW088'), blobDirs: null, band: true, bandIndoor: false },
    band: pngUrl(readGen4Band(rom))
  }
}
