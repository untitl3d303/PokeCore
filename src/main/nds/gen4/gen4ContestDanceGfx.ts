// Images et sons de l'épreuve de danse des concours de Platine. Une image ou un son absent laisse un vide.
import { canvas, type Img } from '../../../shared/dsImg'
import type { DanceArt, DanceSounds } from '../../../shared/sinnohContestDanceShow'
import { dsPng } from '../dsSprites'
import type { NdsRom } from '../ndsRom'
import { openSdat } from '../sdat'
import { contestArt } from './gen4ContestGfx'
import { SOUND_PATH } from './gen4Sound'
import { archive, cellImage, chars, drawScreen, palette, readScreen } from './gen4UiGfx'

const safe = (make: () => string): string => {
  try {
    return make()
  } catch (e) {
    console.error('[concours] image', e)
    return ''
  }
}

export function danceSounds(rom: NdsRom, song: number): DanceSounds {
  let names: string[] = []
  try {
    names = openSdat(rom, SOUND_PATH).names.seq
  } catch (e) {
    console.error('[concours] sons', e)
  }
  const se = (n: string): number => names.indexOf(`SEQ_SE_DP_${n}`)
  return { intro: names.indexOf('SEQ_CO_DRESS'), song, go: se('CON_007'), great: se('CON_021'), good: se('CON_024'), miss: se('CON_026'), end: se('CON_013') }
}

export function danceArt(rom: NdsRom, layout: number): DanceArt {
  const bg = archive(rom, ['contest_graphic/contest_bg.narc'], 41, { 9: 'RGCN', 13: 'RGCN', 14: 'RCSN', 33: 'RLCN' })
  const obj = archive(rom, ['contest_graphic/contest_obj.narc'], 103, { 6: 'RLCN', 55: 'RGCN', 62: 'RECN' })
  // couches de l'arrière vers l'avant : [carte, tuiles, palette]
  const layers = (...list: [number, number, number][]): string =>
    safe(() => {
      const out: Img = canvas(256, 192)
      for (const [map, tiles, pal] of list) drawScreen(out, readScreen(bg[map]), { chars: chars(bg[tiles]), pal: palette(bg[pal]) })
      return dsPng(out)
    })
  const cell = (ncer: number, gfx: number, bank: number, index = 0): string => safe(() => dsPng(cellImage(obj[ncer], obj[gfx], palette(obj[6]), index, bank)))
  // sens 0 haut (rouge), 1 devant (bleu), 2 gauche (vert), 3 droite (jaune)
  const marker: [number, number][] = [[60, 7], [58, 2], [59, 2], [61, 6]]
  return {
    stage: layers([layout ? 15 : 14, 13, 32]),
    touch: layers([7, 9, 31], [28, 18, 33], [17, 18, 33]),
    title: contestArt(rom).title,
    markers: marker.map(([gfx, bank]) => [0, 2, 4].map((i) => cell(62, gfx, bank, i))),
    bubbles: [0, 1, 2].map((i) => cell(56, 55, 3, i)),
    shadow: cell(89, 90, 1),
    spot: cell(92, 93, 1),
    cursor: cell(98, 99, 2),
    you: cell(65, 64, 1),
    star: cell(95, 96, 3)
  }
}
