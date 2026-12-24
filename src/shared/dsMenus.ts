// Écrans « équipe » et « Sac » en combat à l'habillage DS : composition et places, en pixels de la console (256x192).
// Chaque écran rend son fond, ses éléments et ses zones touchables (rang = rang du curseur, null = rien à choisir).
import { hpColorRow, type FontData } from './battleUi'
import { dialog, dialogBox, digits, tile } from './dsBoxes'
import { cursor } from './dsButtons'
import { blit, canvas, cut, fill, label, rgb, shorten, textW, wrapDs, write, type Box, type Img } from './dsImg'
import {
  DS_BAG_CANCEL, DS_BAG_ITEM, DS_BAG_ITEMS, DS_BAG_LAST, DS_BAG_NEXT, DS_BAG_POCKETS, DS_BAG_PREV, DS_BAG_TITLE_LINES, DS_DIGIT,
  DS_PARTY, DS_PARTY_CANCEL, DS_PARTY_SLOTS, DS_SCREEN, DS_STATUS, type DsPocket, type DsStatus, type DsText, type DsUi
} from './dsUi'
import { SELECT_BOXES } from './dsSheet'

/** Images en plus de l'habillage, lues dans la même ROM. */
export interface DsBattleMenus<I = string> {
  select: I // fond du choix après avoir touché une créature
  shift: I // son gros bouton, 240x136
  restore: I // fond du choix de l'attaque qui reçoit des PP
  move: I // bouton d'attaque 128x48
  moveName: DsText
  movePp: DsText
  status: I[] // paralysie, gel, sommeil, poison, brûlure, K.O.
  hold: I // objet tenu
  use: I // fond « utiliser l'objet »
  bagText: DsText // blanc : quantités, nom de la poche, pages, écran de l'objet
  useButton: Record<DsPocket, I>
  prevOff: I
  nextOff: I
  lastOff: I
  sheet?: import('./dsSheet').DsSheetSkin<I> // fiches RÉSUMÉ et CAPACITÉS
  evolution?: { bg: I; spa: string; texts: { evolving: string; congrats: string; stopped: string } } // scène d'évolution de la ROM DS
}
export type DsMenuSkin = DsUi<Img> & { menus: DsBattleMenus<Img> }

export interface DsScene {
  bg: Img
  fg: Img
  boxes: (Box | null)[]
}

const W = DS_SCREEN.w
const H = DS_SCREEN.h

// ---------------------------------------------------------------- place et navigation

/** Ligne du fond montrée à la ligne d de l'image ; y = la même dans les lignes de l'écran (hors 0..191 : marge). */
function backRow(y: number, d: number, period: number): number {
  if (d < 4) return d // le liseré du haut reste au bord de la fenêtre
  if (y < 4) return 8 // et ne se répète pas sous lui
  return y < H ? y : H - period + ((y - H) % period)
}

/** Motif vertical des dernières lignes (rayures), d'après la colonne de gauche. */
function stripePeriod(bg: Img): number {
  const at = (y: number): string => bg.rgba.subarray(y * bg.width * 4, y * bg.width * 4 + 4).join()
  return [1, 2, 4, 8].find((p) => Array.from({ length: 8 }, (_, i) => H - 1 - i).every((y) => at(y) === at(y - p))) ?? 1
}

/** Image de cols x rows : l'écran au centre, son fond prolongé autour (rien d'étiré : des lignes répétées). */
export function stage(s: DsScene, cols: number, rows: number): { img: Img; x: number; y: number } {
  const x = Math.floor((cols - W) / 2)
  const y = Math.floor((rows - H) / 2)
  const out = canvas(cols, rows)
  const period = stripePeriod(s.bg)
  for (let d = 0; d < rows; d++) {
    const from = backRow(d - y, d, period)
    for (let c = 0; c < cols; c++) {
      // à côté de l'écran, ou sur une ligne déplacée : la couleur de la colonne de gauche (jamais un bouton)
      const sx = from === d - y && c >= x && c < x + W ? c - x : 0
      out.rgba.set(s.bg.rgba.subarray((from * W + sx) * 4, (from * W + sx) * 4 + 4), (d * cols + c) * 4)
    }
  }
  blit(out, s.fg, x, y)
  return { img: out, x, y }
}

export type Dir = 'up' | 'down' | 'left' | 'right'

/** Case voisine dans la direction voulue : la plus proche, l'écart de côté comptant double. */
export function moveOn(boxes: (Box | null)[], from: number, dir: Dir): number {
  const a = boxes[from]
  if (!a) return Math.max(0, boxes.findIndex(Boolean))
  const mid = (b: Box): [number, number] => [b.x + b.w / 2, b.y + b.h / 2]
  const [ax, ay] = mid(a)
  let best = from
  let score = Infinity
  boxes.forEach((b, i) => {
    if (!b || i === from) return
    const [bx, by] = mid(b)
    const along = dir === 'left' ? ax - bx : dir === 'right' ? bx - ax : dir === 'up' ? ay - by : by - ay
    const side = dir === 'left' || dir === 'right' ? Math.abs(by - ay) : Math.abs(bx - ax)
    // à l'horizontale, on reste sur la même rangée (à un décalage de la console près)
    if (along <= 0 || ((dir === 'left' || dir === 'right') && side >= (a.h + b.h) / 2)) return
    const n = along + 2 * side
    if (n < score) {
      score = n
      best = i
    }
  })
  return best
}

// ---------------------------------------------------------------- morceaux communs
const fg = (): Img => canvas(W, H)
const scene = (ui: DsMenuSkin, bg: Img, out: Img, boxes: (Box | null)[], sel: number): DsScene => {
  const b = boxes[sel]
  if (b) cursor(ui, out, b)
  return { bg, fg: out, boxes }
}

/** Texte qui tient dans `max` pixels : police voulue, sinon la police système, sinon coupé. */
export function fitText(ui: DsMenuSkin, font: FontData, s: string, max: number): { font: FontData; text: string } {
  if (textW(font, s) <= max) return { font, text: s }
  return { font: ui.fonts.system, text: shorten(ui.fonts.system, s, max) }
}

const centred = (ui: DsMenuSkin, out: Img, font: FontData, s: string, t: DsText, x: number, w: number, y: number): void => {
  const f = fitText(ui, font, s, w)
  label(out, f.font, f.text, t, x, w, y)
}

/** Question en bas à gauche, à côté du bouton retour : 216x32. */
function prompt(ui: DsMenuSkin, out: Img, text: string): void {
  const box = dialogBox(ui, 216)
  blit(out, cut(box, 0, 0, 216, 16), 0, 160)
  blit(out, cut(box, 0, box.height - 16, 216, 16), 0, 176)
  write(out, ui.fonts.message, text, 16, 168, ui.fonts.dialog)
}

/** Message sur la boîte pleine largeur ; il remplace les choix (un appui le ferme). */
export function withMessage(ui: DsMenuSkin, s: DsScene, text: string): DsScene {
  const out = blit(fg(), s.fg, 0, 0)
  dialog(ui, out, wrapDs(ui.fonts.message, text, 216).slice(0, 2), 144)
  return { bg: s.bg, fg: out, boxes: [] }
}

// ---------------------------------------------------------------- équipe

export interface DsMon {
  name: string
  level: number
  hp: number
  maxHp: number
  status?: DsStatus | 'tox'
  fainted: boolean
  active: boolean
  gender?: 'M' | 'F'
  item?: boolean
  icon?: Img | null // image en cours de l'icône, 32x32
}

const centreAt = (out: Img, i: Img, x: number, y: number): void => void blit(out, i, x - (i.width >> 1), y - (i.height >> 1))
const genderOf = (ui: DsMenuSkin, m: DsMon): { s: string; t: DsText } | null =>
  m.gender ? { s: m.gender === 'M' ? '♂' : '♀', t: m.gender === 'M' ? ui.party.male : ui.party.female } : null

function slot(ui: DsMenuSkin, out: Img, m: DsMon, b: Box): void {
  const p = ui.party
  blit(out, p.buttons[m.fainted ? (m.active ? 'activeKo' : 'benchKo') : m.active ? 'active' : 'bench'], b.x, b.y)
  if (m.icon) blit(out, m.icon, b.x + DS_PARTY.icon.x, b.y + DS_PARTY.icon.y)
  if (m.item) centreAt(out, ui.menus.hold, b.x + 24, b.y + 24)
  const g = genderOf(ui, m)
  const gw = g ? textW(ui.fonts.system, g.s) : 0
  const name = fitText(ui, ui.fonts.subscreen, m.name, DS_PARTY.genderRight - gw - DS_PARTY.name.x - 1)
  write(out, name.font, name.text, b.x + DS_PARTY.name.x, b.y + DS_PARTY.name.y, p.name)
  if (g) write(out, ui.fonts.system, g.s, b.x + DS_PARTY.genderRight - gw, b.y + DS_PARTY.name.y, g.t)
  const d = ui.health.partyDigits
  const state = m.fainted ? 5 : m.status ? DS_STATUS.indexOf(m.status === 'tox' ? 'psn' : m.status) : -1
  if (state >= 0) centreAt(out, ui.menus.status[state], b.x + 28, b.y + 40)
  else {
    blit(out, tile(d, DS_DIGIT.level, 2), b.x + DS_PARTY.level.x, b.y + DS_PARTY.level.y)
    digits(out, d, String(m.level), b.x + DS_PARTY.level.x + 16, b.y + DS_PARTY.level.y)
  }
  const px = m.hp > 0 && m.maxHp > 0 ? Math.max(1, Math.floor((m.hp * DS_PARTY.hpBar.w) / m.maxHp)) : 0
  const c = p.hpBar[hpColorRow(px, DS_PARTY.hpBar.w) - 1]
  ;[c.edge, c.core, c.core, c.edge].forEach((col, i) => fill(out, b.x + DS_PARTY.hpBar.x, b.y + DS_PARTY.hpBar.y + i, px, 1, rgb(col)))
  digits(out, d, String(m.hp).padStart(3, ' '), b.x + DS_PARTY.hpCurrent.x, b.y + DS_PARTY.hpCurrent.y)
  digits(out, d, '/', b.x + DS_PARTY.slash.x, b.y + DS_PARTY.slash.y)
  digits(out, d, String(m.maxHp), b.x + DS_PARTY.hpMax.x, b.y + DS_PARTY.hpMax.y)
}

/** Les six cases (rangs 0 à 5) et le retour (rang 6). */
export function partyList(ui: DsMenuSkin, mons: DsMon[], sel: number, ask: string, back: boolean): DsScene {
  const out = fg()
  const boxes = DS_PARTY_SLOTS.map((b, i): Box | null => {
    if (mons[i]) slot(ui, out, mons[i], b)
    else blit(out, ui.party.buttons.empty, b.x, b.y)
    return mons[i] ? b : null
  })
  prompt(ui, out, ask)
  if (back) blit(out, ui.party.cancel, DS_PARTY_CANCEL.x, DS_PARTY_CANCEL.y)
  return scene(ui, ui.party.background, out, [...boxes, back ? DS_PARTY_CANCEL : null], sel)
}

export const SHIFT_BOX: Box = { x: 8, y: 8, w: 240, h: 136 }
/** Créature touchée : envoyer (rang 0) ou revenir (rang 1). */
export function partySelect(ui: DsMenuSkin, m: DsMon, action: string, sel: number): DsScene {
  const out = blit(fg(), ui.menus.shift, SHIFT_BOX.x, SHIFT_BOX.y)
  const g = genderOf(ui, m)
  const gw = g ? textW(ui.fonts.system, g.s) + 8 : 0
  const name = fitText(ui, ui.fonts.subscreen, m.name, 96 - gw)
  const x = 80 + Math.floor((96 - textW(name.font, name.text) - gw) / 2)
  write(out, name.font, name.text, x, 40, ui.party.name)
  if (g) write(out, ui.fonts.system, g.s, x + textW(name.font, name.text) + 8, 40, g.t)
  if (m.icon) blit(out, m.icon, 112, 56)
  if (m.item) centreAt(out, ui.menus.hold, 136, 80)
  centred(ui, out, ui.fonts.subscreen, action, ui.party.name, 88, 80, 102)
  blit(out, ui.party.cancel, DS_PARTY_CANCEL.x, DS_PARTY_CANCEL.y)
  const s = ui.menus.sheet
  if (s) {
    blit(out, s.select, 0, 152)
    SELECT_BOXES.forEach((b, i) => label(out, ui.fonts.subscreen, s.words[18 + i] ?? '', ui.party.name, b.x + 8, 88, 166))
  }
  return scene(ui, ui.menus.select, out, [SHIFT_BOX, DS_PARTY_CANCEL, ...(s ? SELECT_BOXES : [])], sel)
}

export const MOVE_BOXES: Box[] = [0, 1, 2, 3].map((i) => ({ x: (i % 2) * 128, y: 48 + (i >> 1) * 48, w: 128, h: 48 }))

/** Attaque qui reçoit les PP (rangs 0 à 3) ; retour au rang 4. */
export function partyMoves(ui: DsMenuSkin, m: DsMon, moves: { name: string; pp: number; maxPp: number }[], ask: string, sel: number): DsScene {
  const out = fg()
  const x = 40
  const name = fitText(ui, ui.fonts.system, m.name, 72)
  write(out, name.font, name.text, x, 8, ui.menus.movePp)
  const g = genderOf(ui, m)
  if (g) write(out, ui.fonts.system, g.s, x + 72, 8, g.t)
  if (m.icon) blit(out, m.icon, 8, -4)
  if (m.item) centreAt(out, ui.menus.hold, 32, 20)
  const boxes = MOVE_BOXES.map((b, i): Box | null => {
    const v = moves[i]
    if (!v) return null
    blit(out, ui.menus.move, b.x, b.y)
    centred(ui, out, ui.fonts.subscreen, v.name, ui.menus.moveName, b.x + 8, 112, b.y + 8)
    const sys = ui.fonts.system
    const t = ui.menus.movePp
    write(out, sys, 'PP', b.x + 48, b.y + 24, t)
    write(out, sys, String(v.pp), b.x + 88 - textW(sys, String(v.pp)), b.y + 24, t)
    write(out, sys, `/${v.maxPp}`, b.x + 88, b.y + 24, t)
    return b
  })
  prompt(ui, out, ask)
  blit(out, ui.party.cancel, DS_PARTY_CANCEL.x, DS_PARTY_CANCEL.y)
  return scene(ui, ui.menus.restore, out, [...boxes, DS_PARTY_CANCEL], sel)
}

// ---------------------------------------------------------------- Sac

export interface DsItem {
  name: string
  count: number
  icon?: Img | null
}
// Rangs du premier écran : les quatre poches, puis le dernier objet (4) et le retour (5).
export const BAG_MENU: DsPocket[] = ['hp', 'balls', 'status', 'battle']
export const POCKET_PAGE = DS_BAG_ITEMS.length
export const LIST = { prev: POCKET_PAGE, next: POCKET_PAGE + 1, back: POCKET_PAGE + 2 }
export const USE_BOX: Box = { x: 0, y: 152, w: 208, h: 40 }
const icon32 = (out: Img, i: Img | null | undefined, x: number, y: number): void => void (i && centreAt(out, i, x + 16, y + 16))

export function bagMenu(ui: DsMenuSkin, titles: Record<DsPocket, string[]>, last: { item: DsItem; text: string } | null, sel: number): DsScene {
  const out = fg()
  for (const p of BAG_MENU) {
    const at = DS_BAG_POCKETS[p]
    titles[p].forEach((t, i) => centred(ui, out, ui.fonts.subscreen, t, ui.bag.title, at.x + 4, at.w - 8, at.y + DS_BAG_TITLE_LINES[p][i]))
  }
  if (last) {
    icon32(out, last.item.icon, 8, 160)
    centred(ui, out, ui.fonts.subscreen, last.text, ui.bag.title, 40, 160, 166)
  } else blit(out, ui.menus.lastOff, DS_BAG_LAST.x, DS_BAG_LAST.y)
  return scene(ui, ui.bag.menu, out, [...BAG_MENU.map((p) => DS_BAG_POCKETS[p]), last ? DS_BAG_LAST : null, DS_BAG_CANCEL], sel)
}

export function bagList(ui: DsMenuSkin, pocket: DsPocket, items: DsItem[], page: number, pages: number, title: string[], sel: number): DsScene {
  const out = fg()
  const boxes = DS_BAG_ITEMS.map((b, i): Box | null => {
    const it = items[i]
    blit(out, it ? ui.bag.items[pocket] : ui.bag.emptyItem, b.x, b.y)
    if (!it) return null
    centred(ui, out, ui.fonts.subscreen, it.name, ui.bag.name, b.x + DS_BAG_ITEM.name.x, DS_BAG_ITEM.name.w, b.y + DS_BAG_ITEM.name.y)
    icon32(out, it.icon, b.x + DS_BAG_ITEM.icon.x, b.y + DS_BAG_ITEM.icon.y)
    write(out, ui.fonts.system, `x${it.count}`, b.x + DS_BAG_ITEM.amount.x, b.y + DS_BAG_ITEM.amount.y, ui.menus.bagText)
    return b
  })
  const turn = pages > 1
  blit(out, turn ? ui.bag.prev : ui.menus.prevOff, DS_BAG_PREV.x, DS_BAG_PREV.y)
  blit(out, turn ? ui.bag.next : ui.menus.nextOff, DS_BAG_NEXT.x, DS_BAG_NEXT.y)
  blit(out, ui.bag.cancel, DS_BAG_CANCEL.x, DS_BAG_CANCEL.y)
  const sys = ui.fonts.system
  title.forEach((t, i) => centred(ui, out, sys, t, ui.menus.bagText, 88, 80, (title.length > 1 ? 156 : 164) + i * 16))
  const at = 176 + ((32 - textW(sys, '/')) >> 1)
  write(out, sys, '/', at, 164, ui.menus.bagText)
  write(out, sys, String(page + 1), at - textW(sys, String(page + 1)), 164, ui.menus.bagText)
  write(out, sys, String(pages), at + textW(sys, '/'), 164, ui.menus.bagText)
  return scene(ui, ui.bag.list, out, [...boxes, turn ? DS_BAG_PREV : null, turn ? DS_BAG_NEXT : null, DS_BAG_CANCEL], sel)
}

/** Écran d'un objet : utiliser (rang 0) ou revenir (rang 1). */
export function bagUse(ui: DsMenuSkin, pocket: DsPocket, it: DsItem, desc: string, use: string, sel: number): DsScene {
  const out = blit(fg(), ui.menus.useButton[pocket], USE_BOX.x, USE_BOX.y)
  const sys = ui.fonts.system
  icon32(out, it.icon, 24, 28)
  const name = fitText(ui, sys, it.name, 100)
  write(out, name.font, name.text, 56, 32, ui.menus.bagText)
  write(out, sys, `x${it.count}`, 160, 32, ui.menus.bagText)
  wrapDs(sys, desc.replace(/\s+/g, ' '), 216).slice(0, 3).forEach((l, i) => write(out, sys, l, 20, 72 + i * 16, ui.menus.bagText))
  centred(ui, out, ui.fonts.subscreen, use, ui.bag.title, 24, 160, 166)
  blit(out, ui.bag.cancel, DS_BAG_CANCEL.x, DS_BAG_CANCEL.y)
  return scene(ui, ui.menus.use, out, [USE_BOX, DS_BAG_CANCEL], sel)
}
