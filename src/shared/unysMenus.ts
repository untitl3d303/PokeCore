// Écrans de menu de Blanc 2 : leurs images (main/nds/gen5/gen5Screens) et leur composition aux places du jeu.
// Code pur, commun au jeu et aux essais.
import { blit, cut, fill, shorten, textW, write, type Img } from './dsImg'
import type { Box } from './dsImg'
import type { UnysMoreArt } from './unysMoreArt'
import type { UnysBattleArt } from './unysBattleArt'
import type { FontData } from './battleUi'
import type { DsText } from './dsUi'

export interface Placed<I> {
  img: I
  x: number
  y: number
}

export interface UnysArt<I = string> {
  ink: DsText // texte sur fond clair
  light: DsText // texte sur fond sombre
  male: DsText
  female: DsText
  menu: { bg: I; icons: Placed<I>[]; cursor: Placed<I> }
  party: { bg: I; ink: DsText; male: DsText; female: DsText; plates: I[][]; hpFrame: Placed<I>; held: Placed<I>; hp: string[][] }
  sheet: {
    info: I
    memo: I
    stats: I
    moves: I
    detail: I
    tabs: { off: Placed<I>; on: Placed<I> }[]
    plates: Placed<I>[]
    cursor: Placed<I>
    balls: Record<number, Placed<I>> // par numéro d'objet de la ROM
    markings: Placed<I>[]
    shiny: Placed<I>
    categories: I[] // physique, spéciale, statut
  }
  bag: { list: I; item: I; tabs: Placed<I>[]; row: Placed<I>; rowOn: Placed<I>; cursor: Placed<I>; scroll: Placed<I> }
  bar: I // la barre du bas (256x24)
  buttons: Record<'left' | 'right' | 'up' | 'down' | 'close' | 'back', Placed<I>>
  expBar: string
  abilities: Record<number, { name: string; desc: string }>
  moveDescs: Record<number, string>
  place: import('./unysPlace').UnysPlaceArt<I>
  more: UnysMoreArt<I> // les autres écrans
  battle: UnysBattleArt<I> // l'écran de combat
  status: Record<string, Placed<I>>
  types: Record<string, I> // par nom anglais
}

export interface UnysKit {
  art: UnysArt<Img>
  font: FontData
}

export interface UnysScene {
  img: Img
  boxes: (Box | null)[]
}

export const copy = (i: Img): Img => ({ width: i.width, height: i.height, rgba: i.rgba.slice() })
export const stamp = (dst: Img, p: Placed<Img>, x: number, y: number): Img => blit(dst, p.img, x + p.x, y + p.y)
export const right = (dst: Img, font: FontData, s: string, end: number, y: number, t: DsText): void => write(dst, font, s, end - textW(font, s), y, t)

export const text = (kit: UnysKit, dst: Img, s: string, x: number, y: number, t: DsText): void => write(dst, kit.font, s, x, y, t)

// ---------------------------------------------------------------- menu de l'écran du bas

export function unysMenuScene({ art, font }: UnysKit, labels: string[], back: string, sel: number): UnysScene {
  const img = copy(art.menu.bg)
  const boxes: Box[] = []
  labels.forEach((label, i) => {
    const x = (i % 2) * 128 + 64
    const y = (i >> 1) * 48 + 44
    if (i === sel) stamp(img, art.menu.cursor, x, y)
    stamp(img, art.menu.icons[i], x - 32, y)
    // fenêtre du nom : (6 ou 22, 4 + 6 lignes) en tuiles, le fond est décalé de 5 pixels
    write(img, font, shorten(font, label, 76), (i % 2 ? 22 : 6) * 8 + 2, (4 + 6 * (i >> 1)) * 8 + 6, art.light)
    boxes.push({ x: x - 64 + 4, y: y - 22, w: 120, h: 44 })
  })
  const at = labels.length
  write(img, font, back, 128 - (textW(font, back) >> 1), 21 * 8 + 6, art.light)
  if (sel === at) fill(img, 128 - (textW(font, back) >> 1), 21 * 8 + 20, textW(font, back), 1, [255, 255, 255])
  boxes.push({ x: 80, y: 168, w: 96, h: 24 })
  return { img, boxes }
}

// ---------------------------------------------------------------- équipe

export interface UnysMon {
  name: string
  level: number
  hp: number
  max: number
  gender: string
  egg?: boolean
  status?: string // par, frz, slp, psn, brn
  icon?: Img // 32x32
  held?: boolean // tient un objet : la marque du jeu
  item?: Img
  note?: string // remplace le niveau et les PV (compatibilité d'une CT...)
}

/** Coin en tuiles des six plaques. */
const PLATES = [[0, 1], [16, 2], [0, 7], [16, 8], [0, 13], [16, 14]] as const

function hpBar(art: UnysArt<Img>, img: Img, x: number, y: number, hp: number, max: number): void {
  stamp(img, art.party.hpFrame, x + 84, y + 28)
  const width = hp > 0 ? Math.max(1, Math.floor((hp * 48) / max)) : 0
  const tone = art.party.hp[width * 2 > 48 ? 0 : width * 5 > 48 ? 1 : 2]
  const rgb = (c: string): number[] => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16))
  fill(img, x + 61, y + 27, width, 1, rgb(tone[0]))
  fill(img, x + 61, y + 28, width, 1, rgb(tone[1]))
}

/** Liste de l'équipe. `message` : la phrase du bas. */
export function unysPartyScene({ art, font }: UnysKit, mons: UnysMon[], sel: number, swap: number | null, message: string): UnysScene {
  const img = copy(art.party.bg)
  const boxes: (Box | null)[] = []
  PLATES.forEach(([col, row], i) => {
    const x = col * 8
    const y = row * 8
    const m = mons[i]
    const shown = !m ? 2 : i ? 1 : 0
    const tone = m && !m.egg && m.hp <= 0 ? 1 : 0
    blit(img, art.party.plates[tone + (i === sel || i === swap ? 2 : 0)][shown], x, y)
    boxes.push(m ? { x, y, w: 128, h: 48 } : null)
    if (!m) return
    if (m.icon) blit(img, m.icon, x + 24 - 16, y + 16 - 16)
    write(img, font, shorten(font, m.name, 62), x + 41, y + 7, art.party.ink)
    if (m.gender === 'M') write(img, font, '♂', x + 105, y + 7, art.party.male)
    if (m.gender === 'F') write(img, font, '♀', x + 105, y + 7, art.party.female)
    if (m.item) blit(img, m.item, x + 24, y + 16)
    if (m.held) stamp(img, art.party.held, x + 32, y + 24)
    if (m.egg) return
    if (m.note) return write(img, font, shorten(font, m.note, 80), x + 46, y + 29, art.party.ink)
    const status = m.hp <= 0 ? undefined : m.status && art.status[m.status]
    if (status) stamp(img, status, x + 32, y + 42)
    else write(img, font, `N.${m.level}`, x + 9, y + 33, art.party.ink)
    hpBar(art, img, x, y, m.hp, m.max)
    right(img, font, String(m.hp), x + 81, y + 33, art.party.ink)
    write(img, font, '/', x + 82, y + 33, art.party.ink)
    right(img, font, String(m.max), x + 115, y + 33, art.party.ink)
  })
  blit(img, art.bar, 0, 168)
  stamp(img, art.buttons.close, 204, 168)
  stamp(img, art.buttons.back, 224, 168)
  if (message) write(img, font, shorten(font, message, 196), 4, 172, art.party.ink)
  return { img, boxes }
}

// ---------------------------------------------------------------- liste dans le cadre des menus

/** Liste de choix posée en bas à droite de l'image (ou à `right`), dans le cadre de la ROM ; remplace ses zones. */
export function unysList({ art, font }: UnysKit, frame: Img, cursor: Img, s: UnysScene, options: string[], sel: number, end = s.img.width): UnysScene {
  const rows = Math.min(10, options.length)
  const first = Math.max(0, Math.min(sel - 4, options.length - rows))
  const w = Math.min(248, Math.ceil((Math.max(...options.map((o) => textW(font, o))) + 32) / 8) * 8)
  const h = rows * 16 + 16
  const x = end - w - 2
  const y = 192 - h - 2
  const img = copy(s.img)
  // cadre 3x3 tuiles à étirer
  for (let j = 0; j < h; j += 8)
    for (let i = 0; i < w; i += 8) {
      const sx = i === 0 ? 0 : i === w - 8 ? 16 : 8
      const sy = j === 0 ? 0 : j === h - 8 ? 16 : 8
      blit(img, cut(frame, sx, sy, 8, 8), x + i, y + j)
    }
  const boxes: Box[] = []
  options.slice(first, first + rows).forEach((label, i) => {
    const at = first + i
    if (at === sel) blit(img, cursor, x + 8, y + 8 + i * 16)
    write(img, font, shorten(font, label, w - 28), x + 18, y + 9 + i * 16, art.ink)
    boxes[at] = { x: x + 8, y: y + 8 + i * 16, w: w - 16, h: 16 }
  })
  return { img, boxes: Array.from({ length: options.length }, (_, i) => boxes[i] ?? null) }
}
