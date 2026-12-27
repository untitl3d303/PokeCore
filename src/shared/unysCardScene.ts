// Carte dresseur, boîte à badges et carte de la région de Blanc 2 : deux écrans côte à côte, aux places du jeu.
import { blit, canvas, shorten, textW, wrapDs, write, type Box, type Img } from './dsImg'
import { copy, right, stamp, type UnysKit, type UnysScene } from './unysMenus'
import type { UnysMoreArt } from './unysMoreArt'

/** Fenêtres du devant de la carte : ligne en tuiles (colonne 3, 17 tuiles de large, 27 pour la 5e). */
const ROWS = [4, 6, 8, 10, 13, 15, 17] as const

export interface UnysCardData {
  stars: number
  girl?: boolean
  rows: [label: string, value: string][] // six lignes au plus
  have: boolean[] // les huit badges
  badgeTitle: string
}

export function unysCardScene(kit: UnysKit, more: UnysMoreArt<Img>, d: UnysCardData, close: string): UnysScene & { boxes: Box[] } {
  const { art, font } = kit
  const front = copy(more.card.front[Math.max(0, Math.min(5, d.stars))])
  // portrait posé en tuiles (21, 2)
  blit(front, more.card.hero[Math.max(0, Math.min(5, d.stars))][d.girl ? 1 : 0], 168, 16)
  d.rows.slice(0, ROWS.length).forEach(([label, value], i) => {
    const y = ROWS[i] * 8 + 1
    write(front, font, label, 24, y, art.light)
    right(front, font, value, i < 4 ? 160 : 240, y, art.light)
  })
  const badges = copy(more.card.leaders)
  more.card.icons.forEach((icon, i) => d.have[i] && stamp(badges, icon, 16 + 32 * i, 128))
  write(badges, font, d.badgeTitle, 128 - (textW(font, d.badgeTitle) >> 1), 174, art.light)
  stamp(badges, art.buttons.back, 228, 168)
  const img = canvas(512, 192)
  blit(img, front, 0, 0)
  blit(img, badges, 256, 0)
  void close
  return { img, boxes: [{ x: 256 + 228, y: 168, w: 24, h: 24 }] }
}

export interface UnysRegionData {
  map: Img // 256x192 (ou moins haut)
  cursor?: Img
  player?: Img
  at: { x: number; y: number } // curseur, en points de la carte
  me?: { x: number; y: number }
  friends: { x: number; y: number; name: string }[]
  name: string
  lines: string[]
}

const centered = (dst: Img, src: Img, x: number, y: number): Img => blit(dst, src, x - (src.width >> 1), y - (src.height >> 1))

/** À gauche l'écran du haut (nom du lieu), à droite la carte : la boîte 0 est la carte entière. */
export function unysRegionScene({ art, font }: UnysKit, more: UnysMoreArt<Img>, d: UnysRegionData): UnysScene {
  const top = copy(more.region.top)
  write(top, font, d.name, 128 - (textW(font, d.name) >> 1), 50, art.ink)
  d.lines.flatMap((l) => wrapDs(font, l, 208)).slice(0, 6).forEach((l, i) => write(top, font, shorten(font, l, 208), 24, 80 + i * 16, art.ink))
  const map = copy(d.map)
  for (const f of d.friends) {
    if (d.player) centered(map, d.player, f.x, f.y)
    write(map, font, f.name, f.x - (textW(font, f.name) >> 1), f.y + 6, art.light)
  }
  if (d.me && d.player) centered(map, d.player, d.me.x, d.me.y)
  if (d.cursor) centered(map, d.cursor, d.at.x, d.at.y)
  const img = canvas(512, 192)
  blit(img, top, 0, 0)
  blit(img, map, 256, 0)
  stamp(img, art.buttons.back, 228, 168)
  return { img, boxes: [{ x: 228, y: 168, w: 24, h: 24 }, { x: 256, y: 0, w: 256, h: 192 }] }
}
