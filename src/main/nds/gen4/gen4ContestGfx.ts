// Images et sons des concours de Platine pour l'épreuve des capacités. Une image ou un son absent laisse un
// vide, l'épreuve continue.
import { canvas, type Img } from '../../../shared/dsImg'
import type { ShowArt, ShowSounds } from '../../../shared/sinnohContestShow'
import { dsPng } from '../dsSprites'
import type { NdsRom } from '../ndsRom'
import { openSdat } from '../sdat'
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

export function contestSounds(rom: NdsRom): ShowSounds {
  let names: string[] = []
  try {
    names = openSdat(rom, SOUND_PATH).names.seq
  } catch (e) {
    console.error('[concours] sons', e)
  }
  const id = (n: string): number => names.indexOf(n)
  const se = (n: string): number => id(`SEQ_SE_DP_${n}`)
  return { music: id('SEQ_CO_DRESS'), decide: se('DECIDE'), go: se('CON_007'), heart: se('CON_001'), up: se('CON_002'), down: se('CON_003'), max: se('W234'), judge: se('CON_003'), end: se('CON_013') }
}

const cache = new WeakMap<NdsRom, ShowArt>()

export function contestArt(rom: NdsRom): ShowArt {
  const known = cache.get(rom)
  if (known) return known
  const bg = archive(rom, ['contest_graphic/contest_bg.narc'], 41, { 1: 'RGCN', 2: 'RCSN', 30: 'RLCN', 40: 'RLCN' })
  const obj = archive(rom, ['contest_graphic/contest_obj.narc'], 103, { 0: 'RLCN', 31: 'RGCN', 32: 'RECN' })
  // couches d'un écran, de l'arrière vers l'avant : [carte, tuiles, palette]
  const layers = (...list: [number, number, number][]): string =>
    safe(() => {
      const out: Img = canvas(256, 192)
      for (const [map, tiles, pal] of list) drawScreen(out, readScreen(bg[map]), { chars: chars(bg[tiles]), pal: palette(bg[pal]) })
      return dsPng(out)
    })
  const cell = (ncer: number, gfx: number, pal: number, bank = 0, index = 0): string => safe(() => dsPng(cellImage(obj[ncer], obj[gfx], palette(obj[pal]), index, bank)))
  const got: ShowArt = {
    stage: layers([2, 1, 30]),
    box: layers([4, 3, 30]),
    panels: layers([5, 3, 30]),
    title: layers([8, 9, 31], [7, 9, 31]),
    movesBg: layers([29, 11, 40], [6, 11, 40]),
    judgesBg: layers([29, 11, 40], [10, 11, 40]),
    judges: [cell(32, 31, 1), cell(38, 37, 3), cell(35, 34, 2)],
    booths: [2, 4, 5].map((bank) => cell(40, 39, 0, bank)),
    heart: cell(16, 17, 0),
    bigHeart: cell(43, 42, 4),
    marks: [0, 1, 2].map((i) => cell(13, 14, 0, 0, i)),
    types: [48, 52, 51, 53, 54].map((gfx) => cell(49, gfx, 0, 1)),
    sounds: contestSounds(rom)
  }
  cache.set(rom, got)
  return got
}
