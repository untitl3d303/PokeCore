// Apprendre une attaque, à la manière de Blanc 2 : l'écran des attaques de la fiche, avec la cinquième plaque en bas.
import { blit, canvas, shorten, wrapDs, type Box } from './dsImg'
import { copy, right, stamp, text, type UnysKit, type UnysScene } from './unysMenus'

export interface UnysLearnMove {
  name: string
  type: string
  power: number
  pp: number
  category?: number
  accuracy?: number
  desc?: string
}

export interface UnysLearnData {
  title: string
  known: UnysLearnMove[] // quatre au plus
  added: UnysLearnMove
  sel: number // 0 à 3 connues, 4 la nouvelle ; -1 : aucune
  labels: { category: string; power: string; accuracy: string }
}

/** Les cinq plaques aux places du programme (colonne 1, lignes 2, 6, 10, 14 et 20 en tuiles). */
const PLATE_ROWS = [2, 6, 10, 14, 20] as const

/** Zones : les quatre attaques connues puis la nouvelle. */
export function unysLearnScene(kit: UnysKit, d: UnysLearnData): UnysScene {
  const { art, font } = kit
  const main = copy(art.sheet.moves)
  const side = copy(art.sheet.detail)
  const boxes: (Box | null)[] = []
  const rows = [...d.known.slice(0, 4), ...Array<undefined>(Math.max(0, 4 - d.known.length)), d.added]
  rows.forEach((v, i) => {
    const x = 8
    const y = PLATE_ROWS[i] * 8
    boxes.push(v ? { x, y, w: 136, h: 32 } : null)
    if (!v) return
    stamp(main, art.sheet.plates[i % 4], x, y)
    const icon = art.types[v.type]
    if (icon) blit(main, icon, x + 26 - 16, y + 9 - 8)
    text(kit, main, shorten(font, v.name, 90), x + 43, y + 2, art.light)
    text(kit, main, 'PP', x + 53, y + 17, art.light)
    right(main, font, String(v.pp), x + 101, y + 17, art.light)
    if (i === d.sel) stamp(main, art.sheet.cursor, x, y)
  })
  // le détail, aux fenêtres de la fiche : catégorie (10, 6), puissance (10, 8), précision (10, 10), texte (1, 13)
  const v = rows[d.sel] ?? d.added
  text(kit, side, d.labels.category, 81, 49, art.light)
  const category = v.category === undefined ? undefined : art.sheet.categories[v.category]
  if (category) blit(side, category, 172 - 16, 56 - 8)
  text(kit, side, d.labels.power, 81, 65, art.light)
  text(kit, side, v.power ? String(v.power) : '---', 161, 65, art.ink)
  text(kit, side, d.labels.accuracy, 81, 81, art.light)
  text(kit, side, v.accuracy ? String(v.accuracy) : '---', 161, 81, art.ink)
  ;(v.desc ?? '').split('\n').slice(0, 3).forEach((l, i) => text(kit, side, l, 9, 105 + i * 16, art.ink))
  wrapDs(font, d.title, 232).slice(0, 2).forEach((l, i) => text(kit, side, l, 9, 160 + i * 16, art.light))
  const out = canvas(512, 192)
  blit(out, main, 0, 0)
  blit(out, side, 256, 0)
  return { img: out, boxes }
}
