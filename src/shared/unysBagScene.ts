// Le Sac de Blanc 2 : la liste (sac, lignes, curseur, barre du bas) et la fiche de l'objet choisi.
import { blit, canvas, shorten, textW, wrapDs, type Box, type Img } from './dsImg'
import { copy, right, stamp, text, type UnysKit, type UnysScene } from './unysMenus'

export interface UnysBagView {
  pocket: string
  /** Poche de la 5e génération : 0 objets, 1 soins, 2 CT, 3 baies, 4 objets rares. */
  tab: number
  items: { name: string; count: number }[]
  sel: number
  icon?: Img
  desc: string
  message: string
  arrows: boolean // faux quand la poche est imposée
}

export const UNYS_BAG_ROWS = 6
/** Boutons du bas, aux places du jeu. */
export const UNYS_BAG_BUTTONS = { left: 0, right: 120, close: 192, back: 224 } as const

export function unysBagScene(kit: UnysKit, v: UnysBagView): UnysScene {
  const { art, font } = kit
  const list = copy(art.bag.list)
  const item = copy(art.bag.item)
  stamp(list, art.bag.tabs[v.tab] ?? art.bag.tabs[0], 0, 80)
  const first = Math.max(0, Math.min(v.sel - 3, v.items.length - UNYS_BAG_ROWS))
  const boxes: (Box | null)[] = v.items.map(() => null)
  v.items.slice(first, first + UNYS_BAG_ROWS).forEach((it, i) => {
    const y = (i + 1) * 24
    const on = first + i === v.sel
    stamp(list, on ? art.bag.rowOn : art.bag.row, 140, y)
    if (on) stamp(list, art.bag.cursor, 140, y)
    const left = 140 + art.bag.row.x
    text(kit, list, shorten(font, it.name, art.bag.row.img.width - 44), left + 6, y - 8, art.light)
    right(list, font, `×${it.count}`, left + art.bag.row.img.width - 6, y - 8, art.light)
    boxes[first + i] = { x: left, y: y - 12, w: art.bag.row.img.width, h: 24 }
  })
  if (v.items.length > UNYS_BAG_ROWS) stamp(list, art.bag.scroll, 248, 26 + Math.round((116 * first) / (v.items.length - UNYS_BAG_ROWS)))
  blit(list, art.bar, 0, 168)
  if (v.arrows) {
    stamp(list, art.buttons.left, UNYS_BAG_BUTTONS.left, 168)
    stamp(list, art.buttons.right, UNYS_BAG_BUTTONS.right, 168)
  }
  stamp(list, art.buttons.close, UNYS_BAG_BUTTONS.close, 168)
  stamp(list, art.buttons.back, UNYS_BAG_BUTTONS.back, 168)
  // nom de la poche entre les deux flèches
  text(kit, list, v.pocket, 72 - (textW(font, v.pocket) >> 1), 172, art.light)
  const cur = v.items[v.sel]
  text(kit, item, v.pocket, 80, 9, art.light)
  if (cur) {
    text(kit, item, cur.name, 56, 44, art.light)
    text(kit, item, `×${cur.count}`, 160, 68, art.light)
  }
  if (v.icon) blit(item, v.icon, 132 - 16, 80 - 16)
  wrapDs(font, v.message || v.desc, 232).slice(0, 3).forEach((l, i) => text(kit, item, l, 16, 100 + i * 16, art.light))
  const out = canvas(512, 192)
  blit(out, list, 0, 0)
  blit(out, item, 256, 0)
  return { img: out, boxes }
}
