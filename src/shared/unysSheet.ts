// La fiche de Blanc 2 : l'écran du monstre (renseignements) et, à côté, l'autre écran de la page demandée, aux places
// que le jeu donne à ses fenêtres et à ses dessins.
import { blit, canvas, fill, rgb, wrapDs, shorten, type Box, type Img } from './dsImg'
import { copy, right, stamp, text, type UnysKit, type UnysMon, type UnysScene } from './unysMenus'

export interface UnysSheetMon extends UnysMon {
  dex: number
  species: string
  types: string[] // noms anglais
  nature: string
  ability: string
  abilityDesc: string
  trainer: string
  id: string
  exp: number
  toNext: number
  part: number // avancée vers le niveau suivant, 0 à 1
  ball: number // numéro de la Ball dans la ROM (1 à 16)
  shiny: boolean
  itemName: string
  memo: string[]
  stats: [label: string, value: string, mark?: string][]
  ivs: [label: string, value: string][] // « IV / EV »
  hidden: string
  moves: { name: string; pp: number; maxPp: number; type: string; category: number; power: number; accuracy: number; desc: string }[]
}

export const UNYS_SHEET_PAGES = 4
/** Centre du grand dessin du monstre sur son écran (le jeu le place avec sa caméra 3D : valeur estimée). */
export const UNYS_SHEET_SPRITE = { x: 204, y: 80, size: 96 }

export interface UnysSheetLabels {
  dex: string
  name: string
  type: string
  trainer: string
  id: string
  exp: string
  next: string
  item: string
  none: string
  ability: string
  category: string
  power: string
  accuracy: string
  hp: string
  hidden: string
}

/** Coin des quatre plaques d'attaque, en tuiles. */
const PLATES = [[1, 2], [1, 6], [1, 10], [1, 14]] as const
/** Boutons du bas : la position que leur donne le jeu. */
export const UNYS_SHEET_TABS = [0, 40, 80] as const
export const UNYS_SHEET_BUTTONS = { up: 144, down: 168, close: 200, back: 232 } as const

/** Partie « monstre » de l'écran : nom, sexe, niveau, Ball, statut, objet tenu. */
function who(kit: UnysKit, img: Img, m: UnysSheetMon, labels: UnysSheetLabels): void {
  const { art } = kit
  // fenêtre du nom : tuile (19, 0) ; fenêtre de l'objet : tuile (19, 17)
  text(kit, img, shorten(kit.font, m.name, 62), 152 + 25, 1, art.ink)
  if (m.gender === 'M') text(kit, img, '♂', 152 + 89, 1, art.male)
  if (m.gender === 'F') text(kit, img, '♀', 152 + 89, 1, art.female)
  text(kit, img, `N.${m.level}`, 152 + 9, 17, art.ink)
  const ball = art.sheet.balls[m.ball] ?? art.sheet.balls[4]
  stamp(img, ball, 168, 8)
  art.sheet.markings.forEach((mark, i) => stamp(img, mark, [179, 190, 201, 212, 223, 234][i], 127))
  if (m.shiny) stamp(img, art.sheet.shiny, 152, 127)
  const status = m.status && art.status[m.status]
  if (status) stamp(img, status, 241, 31)
  text(kit, img, labels.item, 152 + 10, 136 + 1, art.light)
  text(kit, img, shorten(kit.font, m.itemName || labels.none, 96), 152 + 6, 136 + 17, art.ink)
}

function bar(kit: UnysKit, img: Img, pressed: number): void {
  const { art } = kit
  blit(img, art.bar, 0, 168)
  // le troisième onglet du jeu (rubans) n'apparaît que pour un porteur de ruban : pas ici
  art.sheet.tabs.slice(0, 2).forEach((t, i) => stamp(img, i === pressed ? t.on : t.off, UNYS_SHEET_TABS[i], 168))
  const b = art.buttons
  stamp(img, b.up, UNYS_SHEET_BUTTONS.up, 168)
  stamp(img, b.down, UNYS_SHEET_BUTTONS.down, 168)
  stamp(img, b.close, UNYS_SHEET_BUTTONS.close, 168)
  stamp(img, b.back, UNYS_SHEET_BUTTONS.back, 168)
}

/** `page` : 0 infos et mémo, 1 capacités, 2 IV/EV, 3 attaques. */
export function unysSheetScene(kit: UnysKit, m: UnysSheetMon, page: number, labels: UnysSheetLabels, move: number, held: number | null = null): UnysScene {
  const { art, font } = kit
  const main = copy(page === 3 ? art.sheet.moves : art.sheet.info)
  const side = copy(page === 0 ? art.sheet.memo : page === 3 ? art.sheet.detail : art.sheet.stats)
  const boxes: (Box | null)[] = [null, null, null, null]
  if (page === 3) {
    PLATES.forEach(([col, r], i) => {
      const v = m.moves[i]
      if (!v) return
      const x = col * 8
      const y = r * 8
      stamp(main, art.sheet.plates[i], x, y)
      const icon = art.types[v.type]
      if (icon) blit(main, icon, x + 26 - 16, y + 9 - 8)
      text(kit, main, v.name, x + 43, y + 2, art.light)
      text(kit, main, 'PP', x + 53, y + 17, art.light)
      right(main, font, String(v.pp), x + 97, y + 17, art.light)
      text(kit, main, '/', x + 97, y + 17, art.light)
      text(kit, main, String(v.maxPp), x + 101, y + 17, art.light)
      if (i === move) stamp(main, art.sheet.cursor, x, y)
      if (i === held) fill(main, x + 2, y + 2, 3, 28, [255, 255, 255])
      boxes[i] = { x, y, w: 136, h: 32 }
    })
    who(kit, main, m, labels)
    const v = m.moves[move]
    if (v) {
      text(kit, side, labels.category, 81, 49, art.light)
      const category = art.sheet.categories[v.category]
      if (category) blit(side, category, 172 - 16, 56 - 8)
      text(kit, side, labels.power, 81, 65, art.light)
      text(kit, side, v.power ? String(v.power) : '---', 161, 65, art.ink)
      text(kit, side, labels.accuracy, 81, 81, art.light)
      text(kit, side, v.accuracy ? String(v.accuracy) : '---', 161, 81, art.ink)
      v.desc.split('\n').slice(0, 4).forEach((l, i) => text(kit, side, l, 9, 105 + i * 16, art.ink))
    }
  } else {
    // fenêtres en tuiles (2, 1 + 2 lignes) : libellé à 1, valeur à 65
    const row = (r: number, label: string, value: string): void => {
      text(kit, main, label, 17, r * 8 + 1, art.light)
      text(kit, main, shorten(font, value, 68), 81, r * 8 + 1, art.ink)
    }
    row(1, labels.dex, String(m.dex).padStart(3, '0'))
    row(3, labels.name, m.species)
    row(5, labels.type, '')
    m.types.forEach((t, i) => art.types[t] && blit(main, art.types[t], [96, 130][i] - 16, 40))
    row(7, labels.trainer, m.trainer)
    row(9, labels.id, m.id)
    text(kit, main, labels.exp, 17, 89, art.light)
    text(kit, main, String(m.exp), 81, 105, art.ink)
    text(kit, main, labels.next, 17, 121, art.light)
    text(kit, main, String(m.toNext), 81, 137, art.ink)
    fill(main, 80, 155, Math.round(64 * m.part), 3, rgb(art.expBar))
    who(kit, main, m, labels)
  }
  bar(kit, main, page === 0 ? 0 : 1)
  if (page === 0) {
    // fenêtre du mémo : tuile (4, 5)
    m.memo.flatMap((t) => wrapDs(font, t, 190)).slice(0, 8).forEach((line, i) => text(kit, side, line, 32, 41 + i * 16, art.ink))
  } else if (page === 1 || page === 2) {
    const values = page === 1 ? m.stats : m.ivs
    // PV : fenêtre (8, 4), libellé à 25 ; les autres : fenêtres (8, 7 + 2 lignes)
    values.forEach(([label, value, mark], i) => {
      const y = (i === 0 ? 4 : 5 + 2 * i) * 8 + 1
      text(kit, side, label + (mark ?? ''), i === 0 ? 89 : 65, y, art.light)
      right(side, font, value, i === 0 ? 185 : 169, y, art.ink)
    })
    if (page === 1) {
      // fenêtre du talent : tuile (6, 18) ; nom à 65, description à la ligne suivante
      text(kit, side, labels.ability, 53, 145, art.light)
      text(kit, side, m.ability, 113, 145, art.ink)
      m.abilityDesc.split('\n').slice(0, 2).forEach((l, i) => text(kit, side, l, 53, 161 + i * 16, art.ink))
    } else {
      text(kit, side, 'IV / EV', 89, 9, art.light)
      text(kit, side, labels.hidden, 53, 145, art.light)
      text(kit, side, shorten(font, m.hidden, 190), 53, 161, art.ink)
    }
  }
  const out = canvas(512, 192)
  blit(out, main, 0, 0)
  blit(out, side, 256, 0)
  return { img: out, boxes }
}
