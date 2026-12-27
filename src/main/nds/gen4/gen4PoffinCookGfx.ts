// La marmite des Poffins : images, textes et numéros des sons lus dans la ROM de Platine. Une image ou un son
// absent laisse un vide, la cuisson continue.
import { canvas, type Img } from '../../../shared/dsImg'
import type { CookArt, CookSounds, CookTexts } from '../../../shared/sinnohPoffinBox'
import { dsPng } from '../dsSprites'
import { dsWord } from '../dsLang'
import type { NdsRom } from '../ndsRom'
import { openSdat } from '../sdat'
import { readNcgr } from './gen4Gfx'
import { TEXT_ARCHIVE } from './gen4Names'
import { SOUND_PATH } from './gen4Sound'
import { readGen4Text } from './gen4Text'
import { archive, cellImage, chars, drawScreen, paint, palette, readScreen } from './gen4UiGfx'

/** Image linéaire (sans tuiles) 4 bits de `width` pixels de large. */
function linear(gfx: Buffer, width: number, pal: Uint8Array): Img {
  const data = readNcgr(gfx).data
  const px = new Uint8Array(data.length * 2)
  data.forEach((b, i) => ((px[2 * i] = b & 15), (px[2 * i + 1] = b >> 4)))
  return paint(px, width, pal)
}

const safe = (make: () => string): string => {
  try {
    return make()
  } catch (e) {
    console.error('[Poffins] image', e)
    return ''
  }
}

export function cookTexts(rom: NdsRom): CookTexts {
  const bank = rom.narc(TEXT_ARCHIVE).map(readGen4Text).find((t) => t.length === 26 && dsWord(rom)(/CUISSON/, /RESULTS/).test(t[9] ?? ''))
  if (!bank) throw new Error('textes de la cuisson introuvables')
  const flat = (i: number): string => bank[i].replace(/[\n\r\f]+/g, ' ').trim()
  return {
    result: flat(9), time: flat(10), spilled: flat(12), burnt: flat(14), count: flat(16),
    times: flat(13).replace(/\{[^}]*\}/, '{n}'),
    line: flat(17).replace(/\{109:[^}]*\}/, '{p}').replace(/\{133:1[^}]*\}/, '{l}').replace(/\{133:2[^}]*\}/, '{c}'),
    stored: flat(20).replace(/\{103:[^}]*\}/, '{j}'),
    again: flat(21), full: flat(24), noBerry: flat(25), choose: flat(23),
    warnings: { spill: [flat(4), flat(6), ''], smoke: [flat(3), flat(5), flat(7)] }
  }
}

export function cookSounds(rom: NdsRom): CookSounds {
  let names: string[] = []
  try {
    names = openSdat(rom, SOUND_PATH).names.seq
  } catch (e) {
    console.error('[Poffins] sons', e)
  }
  // noms de la table de sons de la ROM
  const id = (n: string): number => names.indexOf(n)
  const se = (n: string): number => id(`SEQ_SE_DP_NM${n}`)
  return {
    music: id('SEQ_KINOMI1'),
    turn: ['01', '04_2', '07_2'].map(se),
    spill: ['02', '05', '05'].map(se),
    burn: ['03', '03', '08'].map(se),
    arrow: se('12_2'), count: se('10'), go: se('10_2'), finish: se('13'), result: se('14')
  }
}

const cache = new WeakMap<NdsRom, CookArt>()

export function cookArt(rom: NdsRom): CookArt {
  let got = cache.get(rom)
  if (got) return got
  let files: Buffer[] = []
  try {
    files = archive(rom, ['nutmixer.narc'], 48, { 0: 'RGCN', 1: 'RLCN', 2: 'RCSN', 34: 'RGCN', 38: 'RGCN', 40: 'RGCN', 42: 'RGCN' })
  } catch (e) {
    console.error('[Poffins] marmite', e)
  }
  const plane = (gfx: number, pal: number, width: number): string => safe(() => dsPng(linear(files[gfx], width, palette(files[pal]))))
  // poses : [pose, tuiles, palette] de chaque groupe
  const cell = (pose: number, gfx: number, pal: number, i: number): string => safe(() => dsPng(cellImage(files[pose], files[gfx], palette(files[pal]), i)))
  const ui = (i: number): string => cell(13, 14, 8, i)
  got = {
    back: safe(() => dsPng(drawScreen(canvas(256, 192), readScreen(files[2]), { chars: chars(files[0]), pal: palette(files[1]) }))),
    cloth: plane(40, 41, 256),
    pot: plane(38, 39, 256),
    flames: [35, 36, 37].map((p) => plane(34, p, 256)),
    batters: [0, 1, 2].map((i) => plane(42 + 2 * i, 43 + 2 * i, 128)),
    digits: [1, 2, 3].map(ui),
    go: ui(8),
    done: cell(28, 29, 8, 3),
    arrows: [0, 1].map((i) => cell(31, 32, 33, i)),
    spoon: ui(12),
    bubbles: [cell(19, 20, 9, 1), cell(22, 23, 10, 1), cell(22, 23, 10, 0)],
    smoke: [cell(25, 26, 11, 9), cell(25, 26, 11, 12)],
    texts: cookTexts(rom),
    sounds: cookSounds(rom)
  }
  cache.set(rom, got)
  return got
}
