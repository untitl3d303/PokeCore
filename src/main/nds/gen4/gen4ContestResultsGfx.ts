// Écran des résultats d'un concours de Platine, et les phrases du choix du {#Mon} et des rubans, lus dans la ROM.
import { canvas, type Img } from '../../../shared/dsImg'
import type { ResultsOpen } from '../../../shared/sinnohContestGame'
import { dsPng } from '../dsSprites'
import type { NdsRom } from '../ndsRom'
import { openSdat } from '../sdat'
import { TEXT_ARCHIVE } from './gen4Names'
import { SOUND_PATH } from './gen4Sound'
import { readGen4Text } from './gen4Text'
import { archive, chars, drawScreen, palette, readScreen } from './gen4UiGfx'

export function resultsArt(rom: NdsRom): ResultsOpen['art'] {
  let names: string[] = []
  try {
    names = openSdat(rom, SOUND_PATH).names.seq
  } catch (e) {
    console.error('[concours] sons', e)
  }
  let layers = (..._: [number, number, number][]): string => ''
  try {
    const bg = archive(rom, ['contest_graphic/contest_bg.narc'], 41, { 1: 'RGCN', 2: 'RCSN', 30: 'RLCN', 40: 'RLCN' })
    layers = (...list) => {
      const out: Img = canvas(256, 192)
      for (const [map, tiles, pal] of list) drawScreen(out, readScreen(bg[map]), { chars: chars(bg[tiles]), pal: palette(bg[pal]) })
      return dsPng(out)
    }
  } catch (e) {
    console.error('[concours] images', e)
  }
  return {
    stage: layers([22, 23, 35]),
    board: layers([25, 27, 39]),
    spot: layers([26, 27, 39]),
    audience: layers([20, 19, 34]),
    music: names.indexOf('SEQ_CO_KEKKA'),
    fanfare: names.indexOf('SEQ_CO_FANFA'),
    rise: names.indexOf('SEQ_SE_DP_CON_001')
  }
}

export interface HallTexts {
  able: string
  unable: string
  ribbons: string[][] // [catégorie * 4 + rang] -> [nom, description]
}

const cache = new WeakMap<NdsRom, HallTexts>()

/** Banques reconnues à leur forme : le menu de l'équipe (205 phrases) et les rubans (403). */
export function hallTexts(rom: NdsRom): HallTexts {
  const known = cache.get(rom)
  if (known) return known
  const banks = rom.narc(TEXT_ARCHIVE).map(readGen4Text)
  const party = banks.find((t) => t.length === 205 && !!t[180] && !!t[181] && t[180] !== t[181])
  const ribbons = banks.find((t) => t.length === 403)
  const got: HallTexts = {
    able: party?.[180] ?? '',
    unable: party?.[181] ?? '',
    ribbons: Array.from({ length: 20 }, (_, i) => [ribbons?.[33 + i] ?? '', (ribbons?.[106 + i] ?? '').replace(/\n/g, ' ')])
  }
  cache.set(rom, got)
  return got
}
