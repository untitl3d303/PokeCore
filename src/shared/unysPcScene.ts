// Boîtes {#Mon} de Blanc 2 : la fiche (fenêtres de l'écran du haut) à gauche, la boîte et l'équipe à droite.
import { blit, canvas, shorten, textW, write, type Box, type Img } from './dsImg'
import { copy, stamp, type UnysKit, type UnysScene } from './unysMenus'
import type { UnysMoreArt } from './unysMoreArt'

/** La fiche, champ par champ. */
export interface UnysPcInfo {
  dexNo: string
  species: string
  name: string
  level: string
  gender: string
  types: string[]
  nature: string
  ability: string
  item: string
  moves: string[]
}

export interface UnysPcLabels {
  nature: string
  ability: string
  item: string
  moves: string
}

export interface UnysPcData {
  title: string // nom de la boîte
  wall: number
  slots: (Img | null | undefined)[] // 30 icônes de 32x32
  party: (Img | null | undefined)[] // six
  cursor: { zone: 'party' | 'box'; i: number }
  selected: { zone: 'party' | 'box'; i: number } | null
  info: UnysPcInfo | null // le {#Mon} montré
  sprite?: Img // son grand dessin
  labels: UnysPcLabels
  message: string
  buttons: string[] // actions de la barre du bas
}

const slotAt = (i: number): [number, number] => [(i % 6 + 1) * 24, Math.floor(i / 6) * 24 + 48]
/** Cadre de l'équipe posé en (168, 48) : les places que le programme y donne aux six icônes. */
const partyAt = (i: number): [number, number] => [168 + (i % 2 ? 64 : 24), 48 + Math.floor(i / 2) * 32 + (i % 2 ? 24 : 16)]

/** Grand dessin du {#Mon} montré : lutin en (200, 56) de l'écran du haut, sous les types. */
const SPRITE = { x: 200, y: 56 }

/** Les fenêtres de l'écran du haut, en tuiles (colonne, ligne) comme dans le programme. */
function sheet({ art, font }: UnysKit, side: Img, d: UnysPcData): void {
  const at = (s: string, col: number, row: number, w: number): void => write(side, font, shorten(font, s, w * 8), col * 8, row * 8, art.ink)
  if (d.message) at(d.message, 1, 0, 30)
  const m = d.info
  if (!m) return
  at(m.dexNo, 1, 4, 7)
  at(m.species, 1, 6, 8)
  at(m.name, 1, 10, 8)
  at(m.gender, 9, 10, 2)
  at(m.level, 11, 10, 6)
  at(d.labels.nature, 1, 12, 8)
  at(m.nature, 2, 14, 8)
  at(d.labels.ability, 1, 16, 11)
  at(m.ability, 2, 18, 11)
  at(d.labels.item, 1, 20, 12)
  at(m.item, 2, 22, 12)
  at(d.labels.moves, 19, 14, 11)
  m.moves.slice(0, 4).forEach((mv, i) => at(mv, 19, 16 + i * 2, 11))
  if (d.sprite) blit(side, d.sprite, SPRITE.x - (d.sprite.width >> 1), SPRITE.y - (d.sprite.height >> 1))
  m.types.slice(0, 2).forEach((t, i) => art.types[t] && blit(side, art.types[t], 160 + i * 34 - 16, 48 - 8))
}

/** Zones : 0 à 29 la boîte, 30 à 35 l'équipe, puis boîte précédente, nom, suivante, les boutons, fermer. */
export function unysPcScene(kit: UnysKit, more: UnysMoreArt<Img>, d: UnysPcData): UnysScene {
  const { art, font } = kit
  const side = copy(more.box.side)
  sheet(kit, side, d)
  const main = copy(more.box.main)
  blit(main, more.box.walls[d.wall % more.box.walls.length], 0, 16)
  write(main, font, d.title, 84 - (textW(font, d.title) >> 1), 20, art.ink)
  // flèches de la boîte : lutins en (12, 28) et (156, 28)
  stamp(main, more.box.left, 12, 28)
  stamp(main, more.box.right, 156, 28)
  blit(main, more.box.party, 168, 48)
  const boxes: (Box | null)[] = []
  let hand: [number, number] | null = null
  const place = (icon: Img | null | undefined, [x, y]: [number, number], zone: 'party' | 'box', i: number): void => {
    const picked = d.selected?.zone === zone && d.selected.i === i
    // l'icône tenue suit la main, un peu soulevée
    if (icon) blit(main, icon, x - 16, y - 16 - (picked ? 6 : 0))
    if (picked || (!d.selected && d.cursor.zone === zone && d.cursor.i === i)) hand = [x, y - 4 - (picked ? 6 : 0)]
    if (d.selected && !picked && d.cursor.zone === zone && d.cursor.i === i) hand = [x, y - 4]
    boxes.push({ x: 256 + x - 12, y: y - 12, w: 24, h: 24 })
  }
  for (let i = 0; i < 30; i++) place(d.slots[i], slotAt(i), 'box', i)
  for (let i = 0; i < 6; i++) place(d.party[i], partyAt(i), 'party', i)
  // la main du curseur : lutin à 4 points au-dessus de l'icône
  if (hand) stamp(main, more.box.hand, (hand as [number, number])[0], (hand as [number, number])[1])
  blit(main, art.bar, 0, 168)
  boxes.push({ x: 260, y: 16, w: 16, h: 24 }, { x: 284, y: 16, w: 112, h: 24 }, { x: 404, y: 16, w: 16, h: 24 })
  let x = 4
  for (const label of d.buttons) {
    const text = shorten(font, label, 90)
    const w = textW(font, text)
    write(main, font, text, x, 172, art.light)
    boxes.push({ x: 256 + x - 2, y: 169, w: w + 4, h: 22 })
    x += w + 12
  }
  stamp(main, art.buttons.back, 228, 168)
  boxes.push({ x: 256 + 228, y: 168, w: 24, h: 24 })
  const img = canvas(512, 192)
  blit(img, side, 0, 0)
  blit(img, main, 256, 0)
  return { img, boxes }
}
