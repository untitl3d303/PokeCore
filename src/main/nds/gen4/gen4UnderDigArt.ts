// Fouille : images de la ROM (data/ug_fossil, ug_parts, ug_anim) et numéros des bruitages, pris par leur nom.
import { canvas } from '../../../shared/dsImg'
import { solidAt, type DigArt, type DigFrame, type DigRecord } from '../../../shared/sinnohUnderDig'
import type { G4Sheet } from '../../../shared/gen4Effect/types'
import { unpacked, type NdsRom } from '../ndsRom'
import { openSdat } from '../sdat'
import { DIG_PARTS } from './gen4UnderDigData'
import { sheetOf } from './gen4MoveGfx'
import { readNcgr } from './gen4Gfx'
import { chars, drawScreen, drawTile, palette, pngUrl, readScreen } from './gen4UiGfx'

const TICK = 1000 / 60
const DIRT_COLUMNS = [14, 10, 8, 6, 4, 2, 0] // colonne de chaque niveau dans la planche de terre (supposé)
const CRACK_ROWS = [11, 65, 119, 173] // tuiles de la fissure dans les tuiles du cadre (supposé)

const frames = (s: G4Sheet, n: number): DigFrame[] =>
  (s.anims[n]?.frames ?? []).map((f) => ({ png: pngUrl(s.cells[f.cell]), x: s.cells[f.cell].x, y: s.cells[f.cell].y, ms: f.time * TICK }))

const fossil = (rom: NdsRom): Buffer[] => rom.narc('data/ug_fossil.narc')

function screenArt(rom: NdsRom): Pick<DigArt, 'back' | 'crack' | 'buttons'> {
  const [tiles, colors, map] = fossil(rom)
  const screen = readScreen(map)
  const paint = { chars: chars(tiles), pal: palette(colors) }
  const back = drawScreen(canvas(256, 192), screen, paint)
  const crack = drawScreen(canvas(208, 32), screen, paint, 0, 0, 26, 4)
  for (let row = 0; row < 4; row++)
    for (let i = 0; i < 26; i++) drawTile(crack, paint, (screen.at(25 - i, row) & 0xfc00) | (CRACK_ROWS[row] - (i % 3)), (25 - i) * 8, row * 8)
  const button = (base: number): string => {
    const img = canvas(48, 64)
    for (let y = 0; y < 8; y++) for (let x = 0; x < 6; x++) drawTile(img, paint, base + y * 54 + x, x * 8, y * 8)
    return pngUrl(img)
  }
  return { back: pngUrl(back), crack: pngUrl(crack), buttons: { hammer: [button(18), button(30)], pick: [button(36), button(48)] } }
}

function dirtArt(rom: NdsRom): string[] {
  const parts = rom.narc(DIG_PARTS)
  // la planche de terre est la seule image de 16 x 2 tuiles
  const file = parts.find((b) => {
    if (!b.length || unpacked(b).toString('latin1', 0, 4) !== 'RGCN') return false
    const g = readNcgr(b)
    return g.tw === 16 && g.th === 2
  })
  if (!file) throw new Error('planche de terre absente')
  const paint = { chars: chars(file), pal: palette(fossil(rom)[1]), bank: 2 }
  return DIRT_COLUMNS.map((c) => {
    const img = canvas(16, 16)
    for (let k = 0; k < 4; k++) drawTile(img, paint, c + (k & 1) + (k >> 1) * 16, (k & 1) * 8, (k >> 1) * 8)
    return pngUrl(img)
  })
}

/** Un objet enfoui : ses tuiles à la suite, les trous de sa forme laissés vides. */
export function digItemImage(rom: NdsRom, r: DigRecord): string {
  const parts = rom.narc(DIG_PARTS)
  const paint = { chars: chars(parts[r.sprite]), pal: palette(parts[r.pal]), bank: 0 }
  const [tw, th] = [r.w * 2, r.h * 2]
  const img = canvas(tw * 8, th * 8)
  for (let y = 0; y < th; y++)
    for (let x = 0; x < tw; x++) if (solidAt(r, x >> 1, y >> 1)) drawTile(img, paint, y * tw + x, x * 8, y * 8)
  return pngUrl(img)
}

function sounds(rom: NdsRom): DigArt['sounds'] {
  const path = [...rom.files.keys()].find((k) => k.endsWith('pl_sound_data.sdat'))
  const names = path ? openSdat(rom, path).names.seq : []
  const id = (...wanted: string[]): number => wanted.map((w) => names.indexOf(w)).find((i) => i >= 0) ?? 0
  return {
    collapse: id('SEQ_SE_DP_UG_001'),
    pick: id('SEQ_SE_DP_UG_002'),
    hammer: id('SEQ_SE_DP_UG_003'),
    rock: id('SEQ_SE_DP_UG_004'),
    found: id('SEQ_SE_DP_KIRAKIRA3', 'SEQ_SE_DP_KIRAKIRA'),
    shine: id('SEQ_SE_DP_KIRAKIRA4', 'SEQ_SE_PL_KIRAKIRA4'),
    done: id('SEQ_SE_DP_PIRORIRO2')
  }
}

const cache = new WeakMap<NdsRom, DigArt>()

export function digArt(rom: NdsRom): DigArt {
  let art = cache.get(rom)
  if (art) return art
  const a = rom.narc('data/ug_anim.narc')
  const tools = sheetOf(a[6], a[7], a[5], a[4])
  const end = sheetOf(a[3], fossil(rom)[1], a[2], a[1], 2) // couleurs de la terre, comme la barre du haut
  art = {
    ...screenArt(rom),
    dirt: dirtArt(rom),
    anims: tools.anims.map((_, n) => frames(tools, n)),
    crackEnd: end.anims.map((_, n) => frames(end, n)[0]),
    sounds: sounds(rom)
  }
  cache.set(rom, art)
  return art
}
