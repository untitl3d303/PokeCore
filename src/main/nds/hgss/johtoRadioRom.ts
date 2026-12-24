// Radio : textes, tables de réglage et images lus dans la ROM HeartGold, reconnus à leur forme.
import type { RadioArt, RadioDial, RadioHits } from '../../../shared/johtoRadio'
import { unpacked, type NdsRom } from '../ndsRom'
import { overlayCount, readOverlay } from '../ndsOverlay'
import { parseNarc } from '../narc'
import { readGen4Text } from '../gen4/gen4Text'
import { readNanr } from '../gen4/gen4BattleTrainers'
import { canvas, cellImage, chars, drawScreen, palette, pngUrl, readScreen } from '../gen4/gen4UiGfx'

// nombre de lignes des douze banques d'émissions, rangées à la suite
const BANKS = [2, 2, 6, 38, 26, 33, 24, 13, 1, 3, 17, 20]

export interface RadioTexts {
  signal: string[]; unown: string[]; buena: string[]; ads: string[]; drama: string[]; talk: string[]
  town: string[]; music: string[]; flute: string[]; rocket: string[]; search: string[]; profiles: string[]
}

export function radioTexts(rom: NdsRom): RadioTexts | null {
  const banks = rom.narc('msgdata/pl_msg.narc')
  const count = (b: Buffer | undefined): number => (b && b.length > 1 ? b.readUInt16LE(0) : -1)
  const at = banks.findIndex((_, i) => BANKS.every((n, k) => count(banks[i + k]) === n))
  if (at < 0) return null
  const [signal, unown, buena, ads, drama, talk, town, music, flute, rocket, search, profiles] = BANKS.map((_, k) => readGen4Text(banks[at + k]))
  return { signal, unown, buena, ads, drama, talk, town, music, flute, rocket, search, profiles }
}

export interface RadioTables {
  hits: RadioHits
  ads: { cond: number; regions: number; channel: number }[] // une ligne par publicité
  search: number[] // condition de chaque épisode de l'équipe d'exploration
  town: number[] // idem pour le top 3 des villes
}

/** Cercles de réglage : octet 0xFE, x, y, rayon ; la liste finit sur 0xFF. */
function circles(b: Buffer, at: number): RadioDial[] {
  const out: RadioDial[] = []
  for (let o = at; o + 4 <= b.length && b[o] === 0xfe; o += 4) out.push({ x: b[o + 1], y: b[o + 2], r: b[o + 3] })
  return b[at + out.length * 4] === 0xff ? out : []
}

// quatre rectangles (haut, bas, gauche, droite) sur deux rangées et deux colonnes, puis 0xFF
function buttons(b: Buffer): RadioHits['buttons'] | null {
  for (let o = 0; o + 17 <= b.length; o += 4) {
    if (b[o + 16] !== 0xff) continue
    const [a, c, d, e] = [0, 4, 8, 12].map((k) => b.subarray(o + k, o + k + 4))
    const sized = [a, c, d, e].every((r) => r[0] < r[1] && r[1] <= 192 && r[2] < r[3])
    if (sized && a[0] === c[0] && d[0] === e[0] && a[2] === d[2] && c[2] === e[2] && a[0] < d[0] && a[3] < c[2])
      return [a, c, d, e].map((r) => ({ x: r[2], y: r[0], w: r[3] - r[2], h: r[1] - r[0] }))
  }
  return null
}

// conditions croissantes, sans saut, de 0 à `top`
function episodes(b: Buffer, n: number, top: number): number[] | null {
  for (let o = 0; o + n <= b.length; o++) {
    if (b[o] !== 0 || b[o + 1] !== 0 || b[o + n - 1] !== top) continue
    let i = 1
    while (i < n && (b[o + i] === b[o + i - 1] || b[o + i] === b[o + i - 1] + 1)) i++
    if (i === n) return [...b.subarray(o, o + n)]
  }
  return null
}

function adsTable(b: Buffer, n: number): RadioTables['ads'] | null {
  for (let o = 0; o + n * 3 <= b.length; o++) {
    if (b[o] !== 0 || b[o + 1] !== 3 || b[o + 2] !== 255) continue
    let i = 0
    let last = 0
    for (; i < n; i++) {
      const [cond, regions, channel] = b.subarray(o + i * 3, o + i * 3 + 3)
      if (cond < last || cond > last + 1 || regions < 1 || regions > 3 || (channel > 3 && channel !== 255)) break
      last = cond
    }
    if (i === n && last === 7) return Array.from({ length: n }, (_, k) => ({ cond: b[o + k * 3], regions: b[o + k * 3 + 1], channel: b[o + k * 3 + 2] }))
  }
  return null
}

export function radioTables(rom: NdsRom, texts: RadioTexts): RadioTables | null {
  for (let id = 0; id < overlayCount(rom); id++) {
    const b = readOverlay(rom, id)
    let bands: RadioDial[] = []
    let single: RadioDial[] = []
    let wide: RadioDial[] = []
    let area: RadioDial | null = null
    for (let o = 4; o + 4 <= b.length; o += 4) {
      if (b[o] !== 0xfe || b[o - 4] === 0xfe) continue
      const list = circles(b, o)
      const paired = list.length === 10 && list.every((d, i) => i % 2 === 0 || (d.x === list[i - 1].x && d.y === list[i - 1].y && d.r > list[i - 1].r))
      if (paired) bands = list
      else if (list.length === 2 && list[0].x === 128 && list[1].x === 128 && list[0].r < 8) single = list
      else if (list.length === 3 && list.every((d) => d.x === 128) && list[1].r < list[2].r) {
        ;[area] = list // le cercle de l'aiguille précède les deux de la Team Rocket
        wide = list.slice(1)
      }
    }
    if (!bands.length || !single.length || !wide.length || !area) continue
    const ads = adsTable(b, texts.ads.length - 2)
    const search = episodes(b, texts.search.length - 4, 7)
    const town = episodes(b, texts.town.length - 4, 4)
    const corners = buttons(b)
    if (ads && search && town && corners) return { hits: { bands, single, wide, area, buttons: corners }, ads, search, town }
  }
  return null
}

const TYPES = 'RLCN RGCN RECN RNAN '.concat('RLCN '.repeat(12), 'RGCN '.repeat(6), 'RCSN '.repeat(12), 'RGCN '.repeat(6), 'RCSN '.repeat(6)).trim().split(' ')

function archive(rom: NdsRom): Buffer[] | null {
  for (const [name, [from, to]] of rom.files) {
    if (!name.startsWith('a/') || to - from > 300000 || rom.read(from, 4).toString('latin1') !== 'NARC') continue
    const files = parseNarc(rom.read(from, to - from))
    if (files.length !== TYPES.length) continue
    try {
      if (files.every((f, i) => unpacked(f).toString('latin1', 0, 4) === TYPES[i])) return files
    } catch {
      // fichier illisible : ce n'est pas elle
    }
  }
  return null
}

/** Les deux écrans (haut : texte, bas : cadran) et l'aiguille ; `skin` = modèle de la montre (0 garçon, 1 fille). */
export function radioArt(rom: NdsRom, skin: number): RadioArt | null {
  const f = archive(rom)
  if (!f) return null
  const b64 = (u: string): string => u.split(',')[1]
  const screen = (pal: number, gfx: number, maps: number[]): string => {
    const paint = { chars: chars(f[gfx + skin]), pal: palette(f[pal + skin]) }
    const out = canvas(256, 192)
    for (const m of maps) drawScreen(out, readScreen(f[m + skin]), paint)
    return b64(pngUrl(out))
  }
  let cursor: RadioArt['cursor'] = null
  try {
    const pose = readNanr(f[3])[0].frames[0].pose
    const i = cellImage(f[2], f[1], palette(f[0]), pose, 0)
    cursor = { png: b64(pngUrl(i)), x: i.x, y: i.y }
  } catch {
    // sans image d'aiguille, la fenêtre en dessine une
  }
  return { top: screen(4, 34, [40]), bottom: screen(10, 16, [28, 22]), cursor }
}
