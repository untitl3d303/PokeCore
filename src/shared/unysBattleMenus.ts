// Sac et Équipe de Blanc 2 pendant un combat (écran du bas) : poches, objets, plaques de l'équipe. Places : celles
// des fenêtres du jeu (poches et objets du Sac ; plaques de 128x48 de l'équipe, la colonne de droite 8 points plus bas).
import { hpColorRow } from './battleUi'
import { blit, canvas, fill, rgb, shorten, textW, wrapDs, write, type Box, type Img } from './dsImg'
import type { DsStatus, DsText } from './dsUi'
import { stamp, type UnysKit, type UnysScene } from './unysMenus'

export interface UnysBattleItem {
  name: string
  count: number
  icon?: Img | null
}

const center = (out: Img, kit: UnysKit, s: string, cx: number, y: number, ink: DsText): void => write(out, kit.font, s, cx - (textW(kit.font, s) >> 1), y, ink)
const box = (x: number, y: number, w: number, h: number): Box => ({ x, y, w, h })

/** Curseur : les quatre coins autour de la case choisie. */
function choose(out: Img, kit: UnysKit, b: Box | null | undefined): void {
  if (!b) return
  const [tl, bl, tr, br] = kit.art.battle.bottom.cursor
  blit(out, tl, b.x, b.y)
  blit(out, tr, b.x + b.w - tr.width, b.y)
  blit(out, bl, b.x, b.y + b.h - bl.height)
  blit(out, br, b.x + b.w - br.width, b.y + b.h - br.height)
}

function backButton(out: Img, kit: UnysKit): Box {
  blit(out, kit.art.battle.bag.back, 216, 152)
  return box(216, 152, 40, 40)
}

const POCKETS = [box(0, 8, 128, 72), box(0, 80, 128, 72), box(128, 8, 128, 72), box(128, 80, 128, 72)] // soins, statut, Balls, combat
export const UNYS_BATTLE_PAGE = 6

/** Les quatre poches ; zones : poches 0 à 3, dernier objet 4, retour 5. */
export function unysBattlePockets(kit: UnysKit, names: string[][], last: (UnysBattleItem & { label: string }) | null, cursor: number): UnysScene {
  const art = kit.art.battle.bag
  const out = canvas(256, 192)
  blit(out, art.background, 0, 0)
  const boxes: (Box | null)[] = [...POCKETS]
  POCKETS.forEach((b, i) => {
    blit(out, art.pockets[i], b.x, b.y + 4)
    names[i].forEach((n, l) => center(out, kit, n, b.x + 64, b.y + 4 + (names[i].length > 1 ? 16 : 24) + l * 16, kit.art.light))
  })
  if (last) {
    blit(out, art.last, 0, 152)
    center(out, kit, last.label, 100, 164, kit.art.light)
  }
  boxes[4] = last ? box(0, 152, 200, 40) : null
  boxes[5] = backButton(out, kit)
  choose(out, kit, boxes[cursor])
  return { img: out, boxes }
}

const slot = (i: number): Box => box((i % 2) * 128, 8 + (i >> 1) * 48, 128, 48)

/** Une page de six objets ; zones : objets 0 à 5, page précédente 6, suivante 7, retour 8. */
export function unysBattleList(kit: UnysKit, pocket: string, items: UnysBattleItem[], page: number, pages: number, cursor: number): UnysScene {
  const art = kit.art.battle.bag
  const out = canvas(256, 192)
  blit(out, art.background, 0, 0)
  const boxes: (Box | null)[] = [0, 1, 2, 3, 4, 5].map((i) => (items[i] ? slot(i) : null))
  items.slice(0, 6).forEach((it, i) => {
    const b = slot(i)
    blit(out, art.item, b.x, b.y)
    center(out, kit, shorten(kit.font, it.name, 112), b.x + 64, b.y + 7, kit.art.light)
    if (it.icon) blit(out, it.icon, b.x + 16, b.y + 17) // sur le losange clair de la case
    write(out, kit.font, `×${it.count}`, b.x + 68, b.y + 27, kit.art.light)
  })
  if (pages > 1) {
    blit(out, art.prev, 0, 152)
    blit(out, art.next, 40, 152)
  }
  boxes[6] = pages > 1 ? box(0, 152, 40, 40) : null
  boxes[7] = pages > 1 ? box(40, 152, 40, 40) : null
  write(out, kit.font, shorten(kit.font, pocket, 96), 88, 156, kit.art.light)
  if (pages > 1) write(out, kit.font, `${page + 1}/${pages}`, 88, 172, kit.art.light)
  boxes[8] = backButton(out, kit)
  choose(out, kit, boxes[cursor])
  return { img: out, boxes }
}

/** L'objet choisi ; zones : utiliser 0, retour 1. */
export function unysBattleUse(kit: UnysKit, item: UnysBattleItem, desc: string, use: string, cursor: number): UnysScene {
  const art = kit.art.battle.bag
  const out = canvas(256, 192)
  blit(out, art.background, 0, 0)
  fill(out, 8, 16, 240, 128, [24, 24, 28])
  if (item.icon) blit(out, item.icon, 24, 24)
  write(out, kit.font, item.name, 64, 26, kit.art.light)
  write(out, kit.font, `×${item.count}`, 64, 44, kit.art.light)
  wrapDs(kit.font, desc, 224).slice(0, 4).forEach((l, i) => write(out, kit.font, l, 16, 72 + i * 16, kit.art.light))
  blit(out, art.last, 0, 152)
  center(out, kit, use, 100, 164, kit.art.light)
  const boxes = [box(0, 152, 200, 40), backButton(out, kit)]
  choose(out, kit, boxes[cursor])
  return { img: out, boxes }
}

export interface UnysBattleMon {
  name: string
  level: number
  hp: number
  maxHp: number
  gender?: 'M' | 'F'
  status?: DsStatus
  fainted: boolean
  active: boolean
  icon?: Img
}

const plateAt = (i: number): Box => box((i % 2) * 128, (i >> 1) * 48 + (i % 2) * 8, 128, 48)
const HP_INK = ['#20d048', '#f8c028', '#f85038']

function plate(out: Img, kit: UnysKit, m: UnysBattleMon, b: Box, on: boolean): void {
  const art = kit.art.battle
  blit(out, m.fainted ? art.party.plateKo : on ? art.party.plateOn : art.party.plate, b.x, b.y)
  if (m.icon) blit(out, m.icon, b.x + 2, b.y - 1)
  write(out, kit.font, shorten(kit.font, m.name, 80), b.x + 32, b.y + 7, kit.art.light)
  if (m.gender) stamp(out, { img: m.gender === 'M' ? art.gauge.male : art.gauge.female, x: 0, y: 0 }, b.x + 114, b.y + 6)
  const small = art.fonts.small
  if (m.status || m.fainted) {
    if (m.status) stamp(out, kit.art.status[m.status], b.x + 46, b.y + 36)
  } else write(out, small, `N.${m.level}`, b.x + 14, b.y + 31, kit.art.light)
  // barre de PV : 48 points à partir de (64, 24)
  const pixels = m.hp > 0 ? Math.max(1, Math.floor((m.hp * 48) / Math.max(1, m.maxHp))) : 0
  fill(out, b.x + 63, b.y + 24, 50, 5, [40, 40, 40])
  if (pixels) fill(out, b.x + 64, b.y + 25, pixels, 3, rgb(HP_INK[hpColorRow(pixels, 48) - 1]))
  const hp = `${m.hp}/${m.maxHp}`
  write(out, small, hp, b.x + 112 - textW(small, hp), b.y + 31, kit.art.light)
}

/** L'équipe ; zones : places 0 à 5, retour 6. */
export function unysBattleParty(kit: UnysKit, mons: UnysBattleMon[], message: string, back: boolean, cursor: number): UnysScene {
  const art = kit.art.battle.party
  const out = canvas(256, 192)
  blit(out, art.background, 0, 0)
  const boxes: (Box | null)[] = [0, 1, 2, 3, 4, 5].map((i) => (mons[i] ? plateAt(i) : null))
  mons.slice(0, 6).forEach((m, i) => plate(out, kit, m, plateAt(i), i === cursor))
  write(out, kit.font, shorten(kit.font, message, 208), 8, 164, kit.art.light)
  boxes[6] = back ? backButton(out, kit) : null
  choose(out, kit, boxes[cursor])
  return { img: out, boxes }
}

/** Le monstre choisi : l'envoyer (zone 0), son résumé (1), ses capacités (2) ou revenir (3). */
export function unysBattleSelect(kit: UnysKit, m: UnysBattleMon, send: string, cursor: number): UnysScene {
  const art = kit.art.battle.party
  const texts = kit.art.battle.texts
  const out = canvas(256, 192)
  blit(out, art.background, 0, 0)
  plate(out, kit, m, box(64, 40, 128, 48), true)
  const button = (w: number): Img => ({ width: w, height: art.cancel.height, rgba: cropWidth(art.cancel, w) })
  blit(out, button(208), 24, 104)
  center(out, kit, send, 128, 116, kit.art.light)
  const boxes = [box(24, 104, 208, 40), box(8, 152, 100, 40), box(110, 152, 100, 40), backButton(out, kit)]
  ;[texts.summary, texts.moves].forEach((label, i) => {
    const b = boxes[i + 1]
    fill(out, b.x, b.y + 4, b.w, 32, [24, 24, 28])
    center(out, kit, label, b.x + 50, b.y + 12, kit.art.light)
  })
  choose(out, kit, boxes[cursor])
  return { img: out, boxes }
}

function cropWidth(src: Img, w: number): Uint8Array {
  const out = new Uint8Array(w * src.height * 4)
  for (let y = 0; y < src.height; y++) out.set(src.rgba.subarray(y * src.width * 4, (y * src.width + w) * 4), y * w * 4)
  return out
}

/** Les attaques d'un monstre (objet qui rend des PP) ; zones : attaques 0 à 3, retour 4. */
export function unysBattlePp(kit: UnysKit, m: UnysBattleMon, moves: { name: string; pp: number; maxPp: number }[], title: string, cursor: number): UnysScene {
  const out = canvas(256, 192)
  blit(out, kit.art.battle.party.background, 0, 0)
  plate(out, kit, m, box(64, 8, 128, 48), false)
  center(out, kit, title, 128, 60, kit.art.light)
  const at = (i: number): Box => box((i % 2) * 128, 80 + (i >> 1) * 36, 128, 34)
  const boxes: (Box | null)[] = [0, 1, 2, 3].map((i) => (moves[i] ? at(i) : null))
  moves.slice(0, 4).forEach((v, i) => {
    const b = at(i)
    fill(out, b.x + 4, b.y + 1, 120, 32, [24, 24, 28])
    center(out, kit, v.name, b.x + 64, b.y + 2, kit.art.light)
    center(out, kit, `PP ${v.pp}/${v.maxPp}`, b.x + 64, b.y + 18, kit.art.light)
  })
  boxes[4] = backButton(out, kit)
  choose(out, kit, boxes[cursor])
  return { img: out, boxes }
}
