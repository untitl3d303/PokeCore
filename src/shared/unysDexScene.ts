// {#Dex} et liste des habitats de Blanc 2 : la fiche à gauche, la liste à droite.
import { blit, canvas, fill, shorten, textW, write, wrapDs, type Box, type Img } from './dsImg'
import { copy, right, stamp, type UnysKit, type UnysScene } from './unysMenus'
import type { UnysMoreArt } from './unysMoreArt'

export const UNYS_DEX_ROWS = 6

export interface UnysDexData {
  rows: { no: string; name: string; caught: boolean; icon?: Img }[] // les lignes montrées
  sel: number // parmi elles
  info: UnysDexPage
  counts: string
  buttons: string[]
}

/** L'écran de la fiche, ou la carte des zones à sa place. */
export interface UnysDexPage {
  no: string
  name: string
  category: string
  heightLabel: string
  weightLabel: string
  height: string
  weight: string
  text: string
  types: string[]
  footprint?: Img
  area?: { map: Img; title: string; places: string }
}

const centered = (font: UnysKit['font'], dst: Img, s: string, x: number, y: number, t: UnysKit['art']['ink']): void => write(dst, font, s, x - (textW(font, s) >> 1), y, t)

/** La fiche aux fenêtres du programme : nom (16,4,15,5), taille (18,12,13,5), texte (2,17,28,7) en tuiles. */
function page({ art, font }: UnysKit, more: UnysMoreArt<Img>, p: UnysDexPage): Img {
  if (p.area) {
    const out = canvas(256, 192)
    fill(out, 0, 0, 256, 192, [24, 24, 32])
    blit(out, p.area.map, 0, 0)
    centered(font, out, p.area.title, 128, 2, art.light)
    wrapDs(font, p.area.places, 250).slice(0, 2).forEach((l, i) => write(out, font, l, 4, 160 + i * 16, art.light))
    return out
  }
  const side = copy(more.dex.info)
  write(side, font, p.no, 136, 37, art.ink)
  write(side, font, shorten(font, p.name, 72), 176, 37, art.ink)
  centered(font, side, shorten(font, p.category, 118), 188, 54, art.ink)
  write(side, font, p.heightLabel, 144, 100, art.ink)
  right(side, font, p.height, 245, 100, art.ink)
  write(side, font, p.weightLabel, 144, 116, art.ink)
  right(side, font, p.weight, 246, 116, art.ink)
  p.text.split('\n').slice(0, 3).forEach((l, i) => write(side, font, shorten(font, l, 222), 18, 141 + i * 16, art.light))
  // lutins : types en (168, 84) et (208, 84), empreinte en (120, 88)
  p.types.slice(0, 2).forEach((t, i) => art.types[t] && blit(side, art.types[t], [168, 208][i] - 16, 84 - 8))
  if (p.footprint) blit(side, p.footprint, 120 - (p.footprint.width >> 1), 88 - (p.footprint.height >> 1))
  return side
}

const ball = (dst: Img, x: number, y: number): void => {
  for (let j = 0; j < 7; j++)
    for (let i = 0; i < 7; i++) {
      const d = (i - 3) ** 2 + (j - 3) ** 2
      if (d > 10) continue
      const c = d > 5 || j === 3 ? [20, 20, 20] : j < 3 ? [216, 48, 40] : [240, 240, 240]
      dst.rgba.set([...c, 255], ((y + j) * dst.width + x + i) * 4)
    }
}

function bar({ art, font }: UnysKit, img: Img, labels: string[], boxes: (Box | null)[]): void {
  blit(img, art.bar, 0, 168)
  let x = 4
  for (const label of labels) {
    const w = textW(font, label)
    write(img, font, label, x, 172, art.light)
    boxes.push({ x: 256 + x - 2, y: 169, w: w + 4, h: 22 })
    x += w + 12
  }
  stamp(img, art.buttons.back, 228, 168)
  boxes.push({ x: 256 + 228, y: 168, w: 24, h: 24 })
}

/** Zones : les six lignes, les boutons, fermer. Le grand dessin se pose sur l'écran de gauche (UNYS_DEX_SPRITE). */
export function unysDexScene(kit: UnysKit, more: UnysMoreArt<Img>, d: UnysDexData): UnysScene {
  const { art, font } = kit
  const side = page(kit, more, d.info)
  const main = copy(more.dex.list)
  write(main, font, d.counts, 8, 4, art.light)
  const boxes: (Box | null)[] = []
  for (let i = 0; i < UNYS_DEX_ROWS; i++) {
    const r = d.rows[i]
    const y = 20 + i * 24
    boxes.push(r ? { x: 256 + 56, y, w: 192, h: 24 } : null)
    if (!r) continue
    const x = i === d.sel ? 40 : 56
    blit(main, more.dex.rows[r.caught ? 0 : 1], x, y)
    if (r.icon) blit(main, r.icon, x - 34, y - 8)
    write(main, font, r.no, x + 40, y + 5, art.light)
    write(main, font, shorten(font, r.name, 90), x + 92, y + 5, art.light)
  }
  bar(kit, main, d.buttons, boxes)
  const img = canvas(512, 192)
  blit(img, side, 0, 0)
  blit(img, main, 256, 0)
  return { img, boxes }
}

/** Centre et taille du grand dessin sur l'écran de gauche. */
export const UNYS_DEX_SPRITE = { x: 50, y: 72, size: 96 }

export interface UnysHabitatData {
  place: string
  map: Img // carte de la région
  at: { x: number; y: number }
  page: string // « 3/12 »
  kind: string
  species: { icon?: Img; seen: boolean; caught: boolean }[]
  lines: string[]
  buttons: string[]
}

/** Zones : précédent, suivant, les boutons, fermer. */
export function unysHabitatScene(kit: UnysKit, more: UnysMoreArt<Img>, d: UnysHabitatData): UnysScene {
  const { art, font } = kit
  // écran du haut : la carte de la région, le lieu marqué, et le calque de la ROM par-dessus
  const side = canvas(256, 192)
  blit(side, d.map, 0, 0)
  fill(side, d.at.x - 5, d.at.y - 5, 11, 11, [255, 255, 255])
  fill(side, d.at.x - 4, d.at.y - 4, 9, 9, [232, 48, 48])
  blit(side, more.dex.habitatSide, 0, 0)
  write(side, font, d.place, 10, 3, art.light) // bandeau du calque
  d.lines.slice(0, 2).forEach((l, i) => write(side, font, shorten(font, l, 236), 8, 158 + i * 16, art.light))
  const main = copy(more.dex.habitat)
  write(main, font, d.place, 128 - (textW(font, d.place) >> 1), 5, art.light)
  write(main, font, d.kind, 10, 28, art.light)
  write(main, font, d.page, 204 - (textW(font, d.page) >> 1), 28, art.light)
  d.species.slice(0, 30).forEach((m, i) => {
    const x = 20 + (i % 6) * 36
    const y = 46 + Math.floor(i / 6) * 24
    if (m.icon && m.seen) blit(main, m.icon, x, y - 4)
    else write(main, font, '?', x + 13, y + 6, art.light)
    if (m.caught) ball(main, x + 24, y + 18)
  })
  stamp(main, art.buttons.left, 154, 24)
  stamp(main, art.buttons.right, 230, 24)
  const boxes: (Box | null)[] = [{ x: 256 + 154, y: 24, w: 24, h: 20 }, { x: 256 + 230, y: 24, w: 24, h: 20 }]
  bar(kit, main, d.buttons, boxes)
  const img = canvas(512, 192)
  blit(img, side, 0, 0)
  blit(img, main, 256, 0)
  return { img, boxes }
}
