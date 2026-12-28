// Journal de Platine : phrases (banques retrouvées par leur forme), fond et police de la ROM, une image par page.
import { JEV, JOURNAL_EVENTS, type JournalPage } from '../../../shared/sinnohJournal'
import { unpacked, type NdsRom } from '../ndsRom'
import { dsWord } from '../dsLang'
import { ARCHIVES, readZoneHeaders } from './gen4Maps'
import { readGen4Names } from './gen4Names'
import { readGen4Text } from './gen4Text'
import { readFonts, type DsGlyphs } from './gen4UiFont'
import { canvas, chars, drawScreen, fill, palette, pngUrl, readScreen, type Img } from './gen4UiGfx'

const LINE = 16
const ITEM_COUNT = 468

/** Rang de la phrase de chaque évènement dans la banque du journal (supposé). */
const PHRASE: Record<number, number> = {
  [JEV.rested]: 9, [JEV.lab]: 10, [JEV.pc]: 11, [JEV.shopped]: 12, [JEV.lotsShopped]: 13, [JEV.soldLittle]: 14,
  [JEV.soldLot]: 15, [JEV.business]: 16, [JEV.gymTooTough]: 17, [JEV.gym]: 18, [JEV.elite]: 19, [JEV.champion]: 20,
  [JEV.arrived]: 21, [JEV.leftCave]: 22, [JEV.leftBuilding]: 24, [JEV.tower]: 25, [JEV.factory]: 26, [JEV.castle]: 27,
  [JEV.hall]: 28, [JEV.arcade]: 29, [JEV.gameCorner]: 30, [JEV.safari]: 31, [JEV.underground]: 32, [JEV.secretBase]: 33,
  [JEV.item]: 34, [JEV.cut]: 35, [JEV.flew]: 36, [JEV.surf]: 37, [JEV.strength]: 38, [JEV.flash]: 39,
  [JEV.rockSmash]: 40, [JEV.waterfall]: 41, [JEV.rockClimb]: 42, [JEV.defog]: 43, [JEV.dig]: 44, [JEV.lured]: 45,
  [JEV.warped]: 46, [JEV.softboiled]: 47, [JEV.milkDrink]: 48
}
/** Évènements dont la phrase cite le lieu (la précision est une zone). */
const PLACED = new Set<number>([JEV.arrived, JEV.leftCave, JEV.leftBuilding, JEV.cut, JEV.flew, JEV.surf, JEV.strength, JEV.flash, JEV.rockSmash, JEV.waterfall, JEV.rockClimb, JEV.defog, JEV.dig, JEV.warped])

interface Banks {
  text: string[]
  months: string[]
  times: string[]
  gyms: string[]
  items: string[]
  species: string[]
  places: string[]
}

const read = new WeakMap<NdsRom, Banks>()

function banks(rom: NdsRom): Banks {
  let b = read.get(rom)
  if (!b) read.set(rom, (b = findBanks(rom)))
  return b
}

function findBanks(rom: NdsRom): Banks {
  const all = rom.narc(ARCHIVES.text).map(readGen4Text)
  const w = dsWord(rom)
  const find = (what: string, ok: (t: string[]) => boolean): string[] => {
    const hit = all.find(ok)
    if (!hit) throw new Error(`journal, banque de texte introuvable : ${what}`)
    return hit
  }
  const names = readGen4Names(rom)
  return {
    // « Parti de X. » puis la date à deux trous
    text: find('journal', (t) => t.length === 103 && /\{104:/.test(t[0]) && /\{1[0-9a-f]{2}:0/.test(t[1])),
    months: find('mois', (t) => t.length === 12 && /^ma[iy]$/i.test(t[4])),
    times: find('moments', (t) => t.length === 5 && /^(matin|morning)/i.test(t[0])),
    gyms: find('arènes', (t) => t.length === 8 && t.every((s) => /ar[èe]ne|gym/i.test(s))),
    items: find('objets', (t) => t.length === ITEM_COUNT && t[17] === w('Potion', 'Potion')),
    species: names.species,
    places: names.places
  }
}

/** Remplit les trous {1xx:rang,...} et retire les autres commandes. */
export const fillJournal = (line: string, args: (string | number)[]): string =>
  line.replace(/\{1[0-9a-f]{2}:(\d+)[^}]*\}/g, (_, i: string) => String(args[Number(i)] ?? '')).replace(/\{[^}]*\}/g, '')

/** Les lignes d'une page : [hauteur, texte] dans la fenêtre des évènements, et l'en-tête. */
export function journalLines(rom: NdsRom, page: JournalPage): { date: string; weekday: string; rows: [number, string][] } {
  const b = banks(rom)
  const zones = readZoneHeaders(rom)
  const place = (zone: number): string => b.places[zones[zone]?.place] ?? ''
  const [y, m, d] = page.day.split('-').map(Number)
  const rows: [number, string][] = [[0, fillJournal(b.text[0], [place(page.from)])]]
  page.events.slice(0, JOURNAL_EVENTS).forEach(([type, param, name = ''], i) => {
    const msg = PHRASE[type]
    if (msg === undefined) return
    const args: (string | number)[] =
      type === JEV.gym ? [b.gyms[param], name]
      : type === JEV.gymTooTough ? [b.gyms[param]]
      : type === JEV.elite || type === JEV.champion ? [name]
      : type === JEV.item ? [b.items[param] ?? '']
      : PLACED.has(type) ? [place(param)]
      : []
    rows.push([(i + 1) * LINE, fillJournal(b.text[msg], args)])
  })
  const mon = page.mon
  if (mon) {
    const gender = mon.gender === 'M' ? 0 : mon.gender === 'F' ? 1 : -1
    // trois tournures selon la minute de jeu ; la troisième précise le sexe
    const bare = mon.caught ? 49 : 53
    const msg = mon.variant === 0 ? bare : mon.variant === 1 ? bare + 1 : gender < 0 ? bare : (mon.caught ? 51 : 55) + gender
    rows.push([(JOURNAL_EVENTS + 1) * LINE, fillJournal(b.text[msg], [b.species[mon.species] ?? '', b.times[mon.time] ?? ''])])
  }
  const tr = page.trainer
  if (tr) {
    const where = place(tr.zone)
    const long = where.length + tr.name.length // tournure plus courte quand les noms sont longs (seuils supposés)
    const msg = long <= 14 ? 57 : long <= 16 ? 58 : long <= 19 ? 59 : 60
    rows.push([(JOURNAL_EVENTS + 2) * LINE, fillJournal(b.text[msg], [where, tr.name])])
  }
  return { date: fillJournal(b.text[1], [b.months[m - 1] ?? '', d]), weekday: fillJournal(b.text[2 + new Date(y, m - 1, d).getDay()], []), rows }
}

/** Fond du carnet (un par sexe) ; page blanche s'il manque. */
function background(rom: NdsRom, female: boolean): Img {
  const img = canvas(256, 192)
  fill(img, 0, 0, 256, 192, [248, 248, 248])
  try {
    const path = [...rom.files.keys()].find((k) => k.endsWith('f_note_gra.narc'))
    if (!path) return img
    const a = rom.narc(path).map((x) => unpacked(x))
    const g = female ? 1 : 0 // cartes 0/1, images 2/3, couleurs 4/5 : garçon puis fille
    drawScreen(img, readScreen(a[g]), { chars: chars(a[2 + g]), pal: palette(a[4 + g]) })
  } catch (e) {
    console.error('Journal : fond illisible', e)
  }
  return img
}

function write(dst: Img, font: DsGlyphs, pal: Uint8Array, text: string, left: number, top: number): number {
  let x = left
  for (const ch of text) {
    const g = font.glyphs.get(ch)
    const w = font.widths.get(ch) ?? 0
    if (g)
      for (let y = 0; y < LINE; y++)
        for (let c = 0; c < Math.min(16, w); c++) {
          const v = g[y * 16 + c]
          const i = v === '1' ? 1 : v === '2' ? 2 : 0
          if (i && x + c < dst.width && top + y < dst.height) dst.rgba.set([pal[i * 4], pal[i * 4 + 1], pal[i * 4 + 2], 255], ((top + y) * dst.width + x + c) * 4)
        }
    x += w
  }
  return x
}

/** Une image PNG par page, la plus récente d'abord. */
export function journalImages(rom: NdsRom, pages: JournalPage[], female: boolean): string[] {
  const fonts = readFonts(rom)
  const bg = background(rom, female)
  return pages.map((page) => {
    const img: Img = { width: bg.width, height: bg.height, rgba: Uint8Array.from(bg.rgba) }
    const { date, weekday, rows } = journalLines(rom, page)
    // fenêtres de la console : titre aux tuiles (2,2), évènements aux tuiles (4,4)
    const end = write(img, fonts.system, fonts.textPalette, date, 16, 16)
    write(img, fonts.system, fonts.textPalette, weekday, end + 12, 16)
    for (const [y, text] of rows) write(img, fonts.system, fonts.textPalette, text, 32, 32 + y)
    return pngUrl(img)
  })
}
