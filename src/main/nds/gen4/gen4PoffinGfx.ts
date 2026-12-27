// Images et textes de la Boîte à Poffins, lus dans la ROM de Platine. Les archives et les banques de texte
// se reconnaissent à leur forme.
import { canvas } from '../../../shared/dsImg'
import { POFFIN_TYPES } from '../../../shared/sinnohPoffin'
import type { PoffinArt, PoffinTexts } from '../../../shared/sinnohPoffinBox'
import { dsPng } from '../dsSprites'
import { dsWord } from '../dsLang'
import type { NdsRom } from '../ndsRom'
import { TEXT_ARCHIVE } from './gen4Names'
import { poffinNames } from './gen4PoffinNames'
import { readGen4Text } from './gen4Text'
import { archive, cellImage, chars, drawScreen, palette, readScreen } from './gen4UiGfx'

const flat = (s: string): string => s.replace(/[\n\r\f]+/g, ' ').replace(/\{(?![pm]\})[^}]*\}/g, '').trim()
const named = (s: string, hole: string): string => s.replace(/\{1[0-9a-f]{2}:[^}]*\}/i, hole)

export function poffinTexts(rom: NdsRom): PoffinTexts {
  const banks = rom.narc(TEXT_ARCHIVE).map(readGen4Text)
  const w = dsWord(rom)
  const done = w(/ne mangera plus/, /won’t eat any more/)
  const menu = banks.find((t) => t.length === 23 && t[6] === w('FERMER', 'CLOSE') && t[16] === w('TOUT', 'ALL'))
  const eating = banks.find((t) => t.length === 3 && t.every((s) => s.includes('Poffin') && s.startsWith('{')))
  const summary = banks.find((t) => t.some((s) => done.test(s)))
  if (!menu || !eating || !summary) throw new Error('textes de la Boîte à Poffins introuvables')
  const at = summary.findIndex((s) => done.test(s))
  // dans la ROM : sang-froid, robustesse, beauté, grâce, intelligence, puis « rien n'a changé », puis le refus
  const [cool, tough, beauty, cute, smart, nothing] = summary.slice(at - 6, at).map(flat)
  const eat = (i: number): string => flat(named(eating[i], '{m}'))
  return {
    title: menu[0], give: menu[1], trash: menu[2], back: menu[3], smooth: flat(menu[4].replace(/\{.*$/, '')).replace(/\s*:$/, ''), close: menu[6],
    ask: flat(named(menu[7], '{p}')), trashed: flat(named(menu[8], '{p}')), yes: menu[9], no: menu[10],
    flavors: menu.slice(11, 17), raises: menu.slice(17, 22).map(flat),
    refused: flat(summary[at]), eaten: [eat(1), eat(2), eat(0)], nothing, up: [cool, beauty, cute, smart, tough]
  }
}

const cache = new WeakMap<NdsRom, PoffinArt>()

export function poffinArt(rom: NdsRom): PoffinArt {
  let got = cache.get(rom)
  if (got) return got
  // écrans : palette, palette, tuiles x2, (poses), cartes x2
  const box = archive(rom, ['graphic/poru_gra.narc'], 12, { 0: 'RLCN', 2: 'RGCN', 3: 'RGCN', 10: 'RCSN', 11: 'RCSN' })
  const demo = archive(rom, ['graphic/porudemo.narc'], 6, { 0: 'RLCN', 2: 'RGCN', 4: 'RCSN' })
  // images des Poffins : tuiles, pose, animation, puis une palette par sorte
  const act = archive(rom, ['graphic/poruact.narc'], 3 + POFFIN_TYPES, { 0: 'RGCN', 1: 'RECN', 3: 'RLCN' })
  const screen = (files: Buffer[], scr: number, tiles: number, pal: number): string =>
    dsPng(drawScreen(canvas(256, 192), readScreen(files[scr]), { chars: chars(files[tiles]), pal: palette(files[pal]) }))
  got = {
    list: screen(box, 10, 2, 0),
    detail: screen(box, 11, 3, 0),
    eat: screen(demo, 4, 2, 0),
    poffins: Array.from({ length: POFFIN_TYPES }, (_, i) => dsPng(cellImage(act[1], act[0], palette(act[3 + i])))),
    names: poffinNames(rom),
    texts: poffinTexts(rom)
  }
  cache.set(rom, got)
  return got
}
