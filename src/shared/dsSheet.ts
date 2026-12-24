// Fiches RÉSUMÉ et CAPACITÉS de l'équipe pendant un combat de Sinnoh : données et composition, aux places de la
// console (256x192). Les fonds et tous les textes viennent de la ROM.
import { hpColorRow } from './battleUi'
import { cursor } from './dsButtons'
import { blit, canvas, fill, rgb, textW, write, type Box, type Img } from './dsImg'
import { DS_PARTY_CANCEL, type DsText, type DsType } from './dsUi'
import type { DsMenuSkin, DsMon, DsScene } from './dsMenus'

/** Ce que la fiche montre d'un membre de l'équipe (numéros : les noms sont dans l'habillage). */
export interface MonSheet {
  types: DsType[]
  ability: number
  item: string // nom de l'objet tenu ; vide : aucun
  atk: number
  def: number
  spa: number
  spd: number
  spe: number
  toNext: number // points d'expérience avant le niveau suivant
  expPct: number // barre d'expérience, 0 à 1
  moves: { num: number; type: DsType; category: 'Physical' | 'Special' | 'Status'; power: number; accuracy: number; pp: number; maxPp: number }[]
}

type SheetMove = MonSheet['moves'][number]

export interface DsSheetSkin<I = string> {
  summary: { bg: I; fg: I }
  moves: { bg: I; fg: I }
  move: { bg: I; fg: I }
  learn: { bg: I; fg: I } // cinquième attaque : la liste des quatre et la nouvelle
  confirm: { bg: I; fg: I } // sa fiche, avec la barre « oublier »
  select: I // les deux boutons du bas de l'écran de choix, 208x40
  expTiles: I[] // tuiles 8x8 de la barre d'expérience, de 0 à 8 pixels remplis
  label: DsText // intitulés (blanc)
  value: DsText // valeurs (sombre)
  words: string[]
  /** Noms des stats (rang du jeu) et étiquette d'équipier à la montée de niveau. */
  statNames: string[]
  star: I
  starAt: [number, number]
  starText: DsText // banque de texte de l'écran d'équipe du combat
  abilities: string[]
  abilityDescs: string[]
  moveNames: string[]
  moveDescs: string[]
}

// rangs dans la banque de l'écran d'équipe
const W = {
  pp: 14, summary: 18, moves: 19, noItem: 20, level: 23, next: 25, hp: 28, atk: 32, def: 34, spa: 36, spd: 38, spe: 40,
  power: 48, none: 50, accuracy: 51, category: 53, physical: 54, status: 55, special: 56, forget: 58
} as const

const DOWN: Box = { x: 0, y: 152, w: 40, h: 40 }
const UP: Box = { x: 40, y: 152, w: 40, h: 40 }
const MIDDLE: Box = { x: 96, y: 152, w: 104, h: 40 }
/** Rangs : RÉSUMÉ 2, CAPACITÉS 3 de l'écran de choix. */
export const SELECT_BOXES: Box[] = [{ x: 0, y: 152, w: 104, h: 40 }, { x: 104, y: 152, w: 104, h: 40 }]
/** Fiche : 0 suivant, 1 précédent, 2 CAPACITÉS, 3 retour. */
const SUMMARY_BOXES = [DOWN, UP, MIDDLE, DS_PARTY_CANCEL]
const MOVE_SPOTS: Box[] = [0, 1, 2, 3].map((i) => ({ x: (i % 2) * 128, y: 48 + (i >> 1) * 48, w: 128, h: 48 }))
/** Détail : 0 à 3 les attaques, 4 retour. */
const MINI: Box[] = [0, 1, 2, 3].map((i) => ({ x: 88 + (i % 2) * 40, y: 152 + (i >> 1) * 16, w: 40, h: 16 }))

const finish = (ui: DsMenuSkin, bg: Img, out: Img, boxes: (Box | null)[], sel: number): DsScene => {
  const b = boxes[sel]
  if (b) cursor(ui, out, b)
  return { bg, fg: out, boxes }
}
const centre = (out: Img, i: Img | undefined, x: number, y: number): void => void (i && blit(out, i, x - (i.width >> 1), y - (i.height >> 1)))

function layer(s: DsSheetSkin<Img>, which: 'summary' | 'moves' | 'move' | 'learn' | 'confirm'): { bg: Img; out: Img } {
  return { bg: s[which].bg, out: blit(canvas(256, 192), s[which].fg, 0, 0) }
}

/** Bandeau du haut : icône, nom, genre ; les types à droite. */
function header(ui: DsMenuSkin, out: Img, m: DsMon, sheet: MonSheet): void {
  const s = ui.menus.sheet!
  const sys = ui.fonts.system
  centre(out, m.icon ?? undefined, 24, 12)
  write(out, sys, m.name, 40, 8, s.label)
  if (m.gender) write(out, sys, m.gender === 'M' ? '♂' : '♀', 112 - textW(sys, m.gender === 'M' ? '♂' : '♀'), 8, m.gender === 'M' ? ui.party.male : ui.party.female)
  sheet.types.forEach((t, i) => centre(out, ui.types[t], 130 + 34 * i, 16))
}

const right = (ui: DsMenuSkin, out: Img, text: string, x: number, y: number, t: DsText): void => write(out, ui.fonts.system, text, x - textW(ui.fonts.system, text), y, t)
const lines = (ui: DsMenuSkin, out: Img, text: string, x: number, y: number, t: DsText): void =>
  text.split('\n').forEach((l, i) => write(out, ui.fonts.system, l, x, y + 16 * i, t))
function middle(ui: DsMenuSkin, out: Img, text: string, x: number, w: number, y: number, t: DsText): void {
  const f = ui.fonts.subscreen
  write(out, f, text, x + ((w - textW(f, text)) >> 1), y, t)
}

export function summaryScene(ui: DsMenuSkin, m: DsMon, sheet: MonSheet, sel: number): DsScene {
  const s = ui.menus.sheet!
  const { bg, out } = layer(s, 'summary')
  const sys = ui.fonts.system
  const word = (i: number): string => s.words[i] ?? ''
  header(ui, out, m, sheet)
  write(out, sys, word(W.level), 8, 32, s.label)
  write(out, sys, String(m.level), 40, 32, s.label)
  write(out, sys, word(W.next), 8, 48, s.label)
  right(ui, out, String(sheet.toNext), 152, 48, s.value)
  const filled = Math.floor(sheet.expPct * 64)
  for (let i = 0; i < 8; i++) blit(out, s.expTiles[Math.max(0, Math.min(8, filled - i * 8))], 80 + i * 8, 64)
  write(out, sys, word(W.hp), 168, 32, s.label)
  const slash = textW(sys, '/')
  const x = 192 + ((56 - slash) >> 1)
  right(ui, out, String(m.hp), x, 32, s.value)
  write(out, sys, '/' + m.maxHp, x, 32, s.value)
  const px = m.hp > 0 && m.maxHp > 0 ? Math.max(1, Math.floor((m.hp * 48) / m.maxHp)) : 0
  const c = ui.party.hpBar[hpColorRow(px, 48) - 1]
  ;[c.edge, c.core, c.core, c.edge].forEach((col, i) => fill(out, 200, 49 + i, px, 1, rgb(col)))
  const stats: [number, number, number][] = [[W.atk, sheet.atk, 56], [W.def, sheet.def, 72], [W.spa, sheet.spa, 88], [W.spd, sheet.spd, 104], [W.spe, sheet.spe, 120]]
  for (const [w, v, y] of stats) {
    write(out, sys, word(w), 168, y, s.label)
    right(ui, out, String(v), 248, y, s.value)
  }
  write(out, sys, s.abilities[sheet.ability] ?? '', 8, 72, s.label)
  lines(ui, out, s.abilityDescs[sheet.ability] ?? '', 8, 88, s.value)
  write(out, sys, sheet.item || word(W.noItem), 32, 128, s.label)
  middle(ui, out, word(W.moves), 104, 88, 166, ui.party.name)
  return finish(ui, bg, out, SUMMARY_BOXES, sel)
}

function button(ui: DsMenuSkin, out: Img, b: Box, v: SheetMove): void {
  const s = ui.menus.sheet!
  const sys = ui.fonts.system
  middle(ui, out, s.moveNames[v.num] ?? '', b.x + 8, 112, b.y + 8, ui.party.name)
  centre(out, ui.types[v.type], b.x + 24, b.y + 32)
  write(out, sys, s.words[W.pp] ?? '', b.x + 48, b.y + 24, s.label)
  right(ui, out, String(v.pp), b.x + 88, b.y + 24, s.label)
  write(out, sys, '/' + v.maxPp, b.x + 88, b.y + 24, s.label)
}

export function movesScene(ui: DsMenuSkin, m: DsMon, sheet: MonSheet, sel: number): DsScene {
  const s = ui.menus.sheet!
  const { bg, out } = layer(s, 'moves')
  const sys = ui.fonts.system
  header(ui, out, m, sheet)
  const boxes = MOVE_SPOTS.map((b, i): Box | null => {
    const v = sheet.moves[i]
    if (!v) return null
    button(ui, out, b, v)
    return b
  })
  middle(ui, out, s.words[W.summary] ?? '', 104, 88, 166, ui.party.name)
  // 0 à 3 : attaques ; puis suivant, précédent, RÉSUMÉ, retour
  return finish(ui, bg, out, [...boxes, ...SUMMARY_BOXES], sel)
}

function detail(ui: DsMenuSkin, out: Img, v: SheetMove | undefined): void {
  if (!v) return
  const s = ui.menus.sheet!
  const sys = ui.fonts.system
  const word = (i: number): string => s.words[i] ?? ''
  write(out, sys, s.moveNames[v.num] ?? '', 32, 40, s.label)
  centre(out, ui.types[v.type], 136, 48)
  write(out, sys, word(W.pp), 160, 40, s.label)
  const x = 184 + ((40 - textW(sys, '/')) >> 1)
  right(ui, out, String(v.pp), x, 40, s.label)
  write(out, sys, '/' + v.maxPp, x, 40, s.label)
  const cat = word(W.category)
  write(out, sys, cat, 8 + ((96 - textW(sys, cat)) >> 1), 64, s.label)
  const kind = word(v.category === 'Physical' ? W.physical : v.category === 'Special' ? W.special : W.status)
  write(out, sys, kind, 48 + Math.max(0, (56 - textW(sys, kind)) >> 1), 80, s.value)
  write(out, sys, word(W.power), 8, 104, s.label)
  right(ui, out, v.power > 1 ? String(v.power) : word(W.none), 104, 104, s.value)
  write(out, sys, word(W.accuracy), 8, 128, s.label)
  right(ui, out, v.accuracy ? String(v.accuracy) : word(W.none), 104, 128, s.value)
  lines(ui, out, s.moveDescs[v.num] ?? '', 128, 64, s.value)
}

export function moveScene(ui: DsMenuSkin, m: DsMon, sheet: MonSheet, at: number, sel: number): DsScene {
  const s = ui.menus.sheet!
  const { bg, out } = layer(s, 'move')
  const sys = ui.fonts.system
  header(ui, out, m, sheet)
  detail(ui, out, sheet.moves[at])
  return finish(ui, bg, out, [...MINI.map((b, i) => (sheet.moves[i] ? b : null)), DS_PARTY_CANCEL], sel)
}

/** Cinquième attaque : rangs 0 à 3 les attaques connues, 4 la nouvelle, 5 retour (abandon). */
const LEARN_SPOTS: Box[] = [...MOVE_SPOTS, { x: 64, y: 144, w: 128, h: 48 }]

export function learnScene(ui: DsMenuSkin, m: DsMon, sheet: MonSheet, sel: number): DsScene {
  const { bg, out } = layer(ui.menus.sheet!, 'learn')
  header(ui, out, m, sheet)
  const boxes = LEARN_SPOTS.map((b, i): Box | null => {
    const v = sheet.moves[i]
    if (!v) return null
    button(ui, out, b, v)
    return b
  })
  return finish(ui, bg, out, [...boxes, DS_PARTY_CANCEL], sel)
}

const FORGET: Box = { x: 0, y: 152, w: 208, h: 40 }

/** Fiche d'une des cinq : rang 0 « oublier » (pour la nouvelle : ne pas l'apprendre), 1 retour. */
export function learnConfirmScene(ui: DsMenuSkin, m: DsMon, sheet: MonSheet, at: number, sel: number): DsScene {
  const s = ui.menus.sheet!
  const { bg, out } = layer(s, 'confirm')
  header(ui, out, m, sheet)
  detail(ui, out, sheet.moves[at])
  middle(ui, out, s.words[W.forget] ?? '', 0, 208, 166, ui.party.name)
  return finish(ui, bg, out, [FORGET, DS_PARTY_CANCEL], sel)
}
