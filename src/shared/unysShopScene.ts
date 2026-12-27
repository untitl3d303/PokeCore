// Boutique de Blanc 2 : les fenêtres, la barre de choix et les flèches aux places que le programme du jeu leur donne.
import { blit, cut, shorten, textW, wrapDs, write, type Box, type Img } from './dsImg'
import { copy, right, stamp, type UnysKit, type UnysScene } from './unysMenus'
import type { UnysMoreArt } from './unysMoreArt'

export const UNYS_SHOP_ROWS = 7

export interface UnysShopData {
  moneyLabel: string
  money: string
  other: string // passer à la vente / à l'achat ('' : rien)
  items: { name: string; price: string }[]
  sel: number
  icon?: Img
  bag: string // « Sac : n » ('' : pas de fenêtre)
  qty: string // « x2 » ('' : pas de fenêtre)
  total: string
  info: string
  back: string
}

/** Cadre de fenêtre du menu (3x3 tuiles) autour d'un intérieur. */
function framed(img: Img, frame: Img, x: number, y: number, w: number, h: number): void {
  for (let j = -8; j < h + 8; j += 8)
    for (let i = -8; i < w + 8; i += 8) blit(img, cut(frame, i < 0 ? 0 : i >= w ? 16 : 8, j < 0 ? 0 : j >= h ? 16 : 8, 8, 8), x + i, y + j)
}

/** Zones : les sept lignes visibles, puis autre onglet, moins, plus, valider, retour. `first` : premier article montré. */
export function unysShopScene({ art, font }: UnysKit, more: UnysMoreArt<Img>, frame: Img, d: UnysShopData): UnysScene & { first: number } {
  const img = copy(more.shop.bg)
  const first = Math.max(0, Math.min(d.sel - 3, d.items.length - UNYS_SHOP_ROWS))
  const boxes: (Box | null)[] = []
  // fenêtres (tuiles) : titre (1,1,9,2), argent (1,3,9,2), liste (12,1,19,16), description (5,18,27,6)
  write(img, font, shorten(font, d.moneyLabel, 72), 8, 8, art.light)
  right(img, font, d.money, 80, 24, art.light)
  // barre de choix : lutin posé en (172, rang x 16 + 22)
  if (d.items.length) stamp(img, more.shop.cursor, 172, (d.sel - first) * 16 + 22)
  for (let i = 0; i < UNYS_SHOP_ROWS; i++) {
    const it = d.items[first + i]
    const y = 16 + i * 16
    boxes.push(it ? { x: 96, y, w: 152, h: 16 } : null)
    if (!it) continue
    write(img, font, shorten(font, it.name, 152 - textW(font, it.price) - 6), 96, y, art.ink)
    right(img, font, it.price, 248, y, art.ink)
  }
  // icône de l'objet : lutin en (21, 172)
  if (d.icon) blit(img, d.icon, 21 - (d.icon.width >> 1), 172 - (d.icon.height >> 1))
  wrapDs(font, d.info, 216).slice(0, 3).forEach((l, i) => write(img, font, l, 40, 144 + i * 16, art.light))
  if (d.bag) {
    framed(img, frame, 8, 120, 120, 16) // fenêtre (1,15,15,2)
    write(img, font, shorten(font, d.bag, 120), 8, 120, art.ink)
  }
  if (d.qty) {
    framed(img, frame, 144, 120, 104, 16) // fenêtre (18,15,13,2) : quantité à 0, prix à 35
    write(img, font, d.qty, 144, 120, art.ink)
    write(img, font, shorten(font, d.total, 69), 179, 120, art.ink)
    stamp(img, more.shop.up, 156, 108)
    stamp(img, more.shop.down, 156, 144)
  }
  // le programme passe par un menu avant la boutique : ici, l'autre onglet et le retour à gauche
  if (d.other) {
    framed(img, frame, 8, 56, 72, 16)
    write(img, font, shorten(font, d.other, 72), 8, 56, art.ink)
  }
  framed(img, frame, 8, 88, 72, 16)
  write(img, font, shorten(font, d.back, 72), 8, 88, art.ink)
  boxes.push(d.other ? { x: 0, y: 48, w: 88, h: 30 } : null)
  boxes.push(d.qty ? { x: 140, y: 136, w: 32, h: 16 } : null)
  boxes.push(d.qty ? { x: 140, y: 100, w: 32, h: 16 } : null)
  boxes.push(d.qty ? { x: 144, y: 120, w: 104, h: 16 } : null)
  boxes.push({ x: 0, y: 80, w: 88, h: 30 })
  return { img, boxes, first }
}
