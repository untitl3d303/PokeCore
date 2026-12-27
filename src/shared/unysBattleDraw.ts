// Écran de combat de Blanc 2 : cadres de PV, bande sous la scène (message, menu, attaques, cibles), composés avec les images de la ROM. Places : celles que le jeu écrit.
import { hpColorRow } from './battleUi'
import { blit, canvas, cut, shorten, textW, wrapDs, write, type Box, type Img } from './dsImg'
import type { DsStatus, DsText } from './dsUi'
import { ppTone } from './dsUi'
import { stamp, type UnysKit } from './unysMenus'
import type { UnysGaugeFrame } from './unysBattleArt'

// ---------------------------------------------------------------- cadres de PV

export type UnysBattleShape = 'single' | 'double' | 'triple' | 'rotation'

// Point où le jeu pose le cadre de chaque place (0, 2, 4 : joueur ; 1, 3, 5 : adversaire), écran de 256x192.
const GAUGE_AT: Record<UnysBattleShape, [number, number][]> = {
  single: [[216, 120], [44, 40]],
  double: [[216, 100], [48, 28], [220, 128], [44, 52]],
  triple: [[216, 98], [48, 20], [220, 117], [44, 39], [224, 136], [40, 58]],
  rotation: [[220, 117], [44, 39], [216, 98], [48, 20], [224, 136], [40, 58]]
}
export const unysGaugeAt = (shape: UnysBattleShape, pos: number): { x: number; y: number } => {
  const p = GAUGE_AT[shape][pos] ?? GAUGE_AT[shape][pos % 2]
  return { x: p[0] + (pos % 2 ? 16 : -16), y: p[1] } // l'entrée en glissant finit 16 points vers le milieu
}

export const UNYS_GAUGE = { w: 160, h: 48, x: 72, y: 16 } as const // image d'un cadre, et le point du jeu dedans

/** Coin et échelle d'un cadre dans une scène de w x h points : comme sur la console, l'adversaire calé en haut à gauche,
 *  le joueur en bas à droite, écart à la bande du bas gardé. Six cadres : réduits, pour ne cacher aucun monstre. */
export function unysGaugeBox(shape: UnysBattleShape, pos: number, w: number, h: number): { x: number; y: number; k: number } {
  const k = shape === 'triple' || shape === 'rotation' ? 0.65 : 1
  const p = unysGaugeAt(shape, pos)
  if (pos % 2) return { x: (p.x - UNYS_GAUGE.x) * k, y: (p.y - UNYS_GAUGE.y) * k, k }
  // en rotatif, un monstre du joueur est en bas à droite : ses cadres passent au milieu, où il n'y a personne
  return { x: w - (256 - p.x + UNYS_GAUGE.x) * k - (shape === 'rotation' ? 66 : 0), y: h - (144 - p.y + UNYS_GAUGE.y) * k, k }
}

export interface UnysGaugeMon {
  name: string
  gender?: 'M' | 'F'
  level: number
  hp: number
  bar: number // PV animés
  max: number
  exp: number // 0 à 1
  status?: DsStatus
  caught: boolean
  flash?: number // 0 à 8 seizièmes de rouge sur le cadre touché
}


/** Fondu vers le rouge sombre (couleur 0x0010 de la console). */
function reddened(img: Img, k: number): Img {
  const rgba = img.rgba.slice()
  for (let i = 0; i < rgba.length; i += 4) for (let c = 0; c < 3; c++) rgba[i + c] = Math.round(rgba[i + c] * (1 - k) + (c ? 0 : 132) * k)
  return { ...img, rgba }
}

export function unysGauge(kit: UnysKit, foe: boolean, shape: UnysBattleShape, m: UnysGaugeMon): Img {
  const b = kit.art.battle
  const multi = shape === 'triple' || shape === 'rotation'
  const g: UnysGaugeFrame<Img> = multi ? (foe ? b.gauge.foeMulti : b.gauge.playerMulti) : foe ? b.gauge.foe : b.gauge.player
  const out = canvas(UNYS_GAUGE.w, UNYS_GAUGE.h)
  const { x, y } = UNYS_GAUGE
  stamp(out, g.frame, x, y)
  const font = b.fonts.small
  const name = shorten(font, m.name, 62)
  write(out, font, name, x + g.name.x + (textW(font, name) > 48 ? 2 : 8), y + g.name.y + 5, b.white)
  write(out, font, String(m.level), x + g.level.x, y + g.level.y + 5, b.white)
  if (m.gender) blit(out, m.gender === 'M' ? b.gauge.male : b.gauge.female, x + g.sex.x, y + g.sex.y)
  if (foe && m.caught) blit(out, b.gauge.caught, x - 56, y - 8)
  // barre de PV : 6 tuiles de 8 points
  const bx = x + (foe ? 0 : 8)
  const by = y + 7
  stamp(out, b.gauge.hpBar, bx, by)
  const pixels = m.max > 0 && m.bar > 0 ? Math.min(48, Math.max(1, Math.floor((m.bar * 48) / m.max))) : 0
  const color = b.gauge.hp[hpColorRow(pixels, 48) - 1]
  for (let i = 0; i < 6; i++) blit(out, color[Math.max(0, Math.min(8, pixels - i * 8))], bx - 16 + i * 8, by + b.gauge.hpBar.y)
  if (m.status) stamp(out, kit.art.status[m.status], x + (foe ? -38 : -30), y + 8)
  if (!foe && shape === 'single') { // à deux et à trois, le jeu ne montre que la barre
    const nx = x + 16
    const ny = y + 13
    stamp(out, b.gauge.numbers, nx, ny)
    const digit = (n: number, at: number): void => void blit(out, b.gauge.digits[n], nx - 24 + at * 8, ny + b.gauge.numbers.y)
    const hp = String(Math.max(0, m.hp))
    ;[...hp].forEach((c, i) => digit(Number(c), 3 - hp.length + i))
    ;[...String(m.max)].forEach((c, i) => digit(Number(c), 4 + i))
  }
  if (!foe && !multi) {
    const ex = x + 8
    const ey = y + 21
    stamp(out, b.gauge.expBar, ex, ey)
    const full = Math.floor(Math.max(0, Math.min(1, m.exp)) * 80)
    for (let i = 0; i < 10; i++) blit(out, b.gauge.exp[Math.max(0, Math.min(8, full - i * 8))], ex - 40 + i * 8, ey + b.gauge.expBar.y)
  }
  return m.flash ? reddened(out, m.flash / 16) : out
}

// ---------------------------------------------------------------- bande sous la scène

export interface UnysBandMove {
  name: string
  type: number // numéro du jeu ; -1 : case vide
  typeName: string
  pp: number
  max: number
  disabled?: boolean
}

export type UnysBand =
  | { kind: 'message'; lines: string[] }
  | { kind: 'actions'; disabled: boolean[]; cursor: number; shift?: boolean } // shift : « Dépl. » à la place de la fuite (triple, bouts)
  | { kind: 'moves'; moves: (UnysBandMove | null)[]; cursor: number; reserve?: { name: string; on: boolean }[] } // rotatif : les deux autres
  | { kind: 'choice'; labels: string[]; foe: boolean[]; disabled: boolean[]; cursor: number; back: boolean; columns?: number }

export interface UnysBandScene {
  img: Img
  boxes: (Box | null)[]
  back: Box | null
}

/** Morceau d'image à la largeur `w` : ses deux bords (`edge`) et son milieu (le libellé). */
function narrow(src: Img, w: number, edge: number, start?: number): Img {
  if (w >= src.width) return src
  const out = canvas(w, src.height)
  const mid = w - edge * 2
  const from = start ?? (src.width - mid) >> 1
  const col = (sx: number, dx: number): void => {
    for (let y = 0; y < src.height; y++) out.rgba.set(src.rgba.subarray((y * src.width + sx) * 4, (y * src.width + sx) * 4 + 4), (y * w + dx) * 4)
  }
  for (let i = 0; i < edge; i++) {
    col(i, i)
    col(src.width - edge + i, w - edge + i)
  }
  for (let i = 0; i < mid; i++) col(from + i, edge + i)
  return out
}

/** Plaque à la taille voulue : bords gardés, lignes et colonnes du milieu prises à pas régulier. */
export function fitPlate(src: Img, w: number, h: number, edge = 16): Img {
  const out = canvas(w, h)
  const pick = (i: number, size: number, full: number, keep: number): number =>
    i < keep ? i : i >= size - keep ? full - (size - i) : keep + Math.floor(((i - keep + 0.5) * (full - keep * 2)) / (size - keep * 2))
  for (let y = 0; y < h; y++) {
    const sy = pick(y, h, src.height, 4)
    for (let x = 0; x < w; x++) {
      const sx = pick(x, w, src.width, edge)
      out.rgba.set(src.rgba.subarray((sy * src.width + sx) * 4, (sy * src.width + sx) * 4 + 4), (y * w + x) * 4)
    }
  }
  return out
}

/** Quatre coins du curseur autour d'une case. */
function frameCursor(out: Img, kit: UnysKit, b: Box): void {
  const [tl, bl, tr, br] = kit.art.battle.bottom.cursor
  blit(out, tl, b.x - 2, b.y - 2)
  blit(out, tr, b.x + b.w - tr.width + 2, b.y - 2)
  blit(out, bl, b.x - 2, b.y + b.h - bl.height + 2)
  blit(out, br, b.x + b.w - br.width + 2, b.y + b.h - br.height + 2)
}

function dim(out: Img, b: Box): void {
  for (let y = b.y; y < b.y + b.h; y++)
    for (let x = b.x; x < b.x + b.w; x++) {
      const i = (y * out.width + x) * 4
      for (let k = 0; k < 3; k++) out.rgba[i + k] >>= 1
    }
}

const center = (out: Img, kit: UnysKit, s: string, cx: number, y: number, ink: DsText, max: number): void => {
  const t = shorten(kit.font, s, max)
  write(out, kit.font, t, cx - (textW(kit.font, t) >> 1), y, ink)
}

/** Fond de la bande : les rayures de l'écran du bas, prolongées. */
function stripes(kit: UnysKit, cols: number, rows: number): Img {
  const out = canvas(cols, rows)
  const bg = kit.art.battle.bottom.background
  for (let y = 0; y < rows; y += 48) for (let x = 0; x < cols; x += 256) blit(out, { width: 256, height: 48, rgba: bg.rgba.subarray(144 * 1024) }, x, y)
  return out
}

/** `cursor` du choix d'attaque posé sur la flèche de retour. */
export const UNYS_ON_BACK = -1

/** Places du choix d'attaque dans la bande de 256x48 ; `back` prend toute la hauteur (la flèche y est centrée). */
export function unysMoveBoxes(rotation: boolean): { slots: Box[]; reserve: Box[]; back: Box } {
  const w = rotation ? 84 : 112
  return {
    slots: [0, 1, 2, 3].map((i) => ({ x: (i % 2) * (w + 1), y: (i >> 1) * 24, w, h: 24 })),
    reserve: [0, 1].map((k) => ({ x: 170, y: k * 24, w: 55, h: 24 })),
    back: { x: 226, y: 0, w: 30, h: 48 }
  }
}

/** La bande sous la scène : 256x48 au centre d'une image de `cols` x `rows`. */
export function unysBand(kit: UnysKit, cols: number, rows: number, v: UnysBand): UnysBandScene {
  const b = kit.art.battle
  const ox = (cols - 256) >> 1
  const oy = (rows - 48) >> 1
  if (v.kind === 'message') {
    const out = canvas(cols, rows)
    const src = b.msgBox
    // le cadre du jeu, étiré au milieu s'il faut plus large ou plus haut
    for (let y = 0; y < rows; y++) {
      const sy = y - oy < 8 ? Math.min(y, 7) : y >= rows - 8 ? 48 - (rows - y) : Math.min(39, Math.max(8, y - oy))
      for (let x = 0; x < cols; x++) {
        const sx = x < 8 ? x : x >= cols - 8 ? 256 - (cols - x) : 128
        out.rgba.set(src.rgba.subarray((sy * 256 + sx) * 4, (sy * 256 + sx) * 4 + 4), (y * cols + x) * 4)
      }
    }
    v.lines.slice(-2).forEach((l, i) => write(out, kit.font, l, ox + 8, oy + 8 + i * 16, b.message))
    return { img: out, boxes: [], back: null }
  }
  const out = stripes(kit, cols, rows)
  const at = (x: number, y: number, w: number, h: number): Box => ({ x: ox + x, y: oy + y, w, h })
  let boxes: (Box | null)[] = []
  let back: Box | null = null
  const backAt = (): void => {
    const img = narrow(b.bottom.back, 30, 8, 9) // la flèche seule
    back = at(226, (48 - img.height) >> 1, 30, img.height)
    blit(out, img, back.x, back.y)
  }
  if (v.kind === 'actions') {
    // « ATTAQUE ! », Sac, équipe, fuite : les boutons du jeu côte à côte
    const list = [
      { img: b.bottom.fight, x: 0 },
      { img: narrow(b.bottom.bag, 52, 8), x: 88 },
      { img: narrow(b.bottom.team, 66, 4), x: 140 },
      { img: narrow(v.shift ? b.bottom.shift : b.bottom.run, 50, 4), x: 206 }
    ]
    // ordre du menu : attaque, sac, équipe, fuite
    boxes = list.map((e) => at(e.x, 48 - e.img.height, e.img.width, e.img.height))
    list.forEach((e, i) => {
      blit(out, e.img, boxes[i]!.x, boxes[i]!.y)
      if (v.disabled[i]) dim(out, boxes[i]!)
    })
  } else if (v.kind === 'moves') {
    // rotatif : plaques plus étroites, une colonne pour les deux monstres en retrait (cases 4 et 5)
    const w = v.reserve ? 84 : 112
    const geo = unysMoveBoxes(Boolean(v.reserve))
    const slot = (i: number): Box => at(geo.slots[i].x, geo.slots[i].y, geo.slots[i].w, geo.slots[i].h)
    boxes = [0, 1, 2, 3].map((i) => (v.moves[i] ? slot(i) : null))
    ;[0, 1, 2, 3].forEach((i) => {
      const m = v.moves[i]
      const box = slot(i)
      blit(out, fitPlate(m ? b.bottom.plates[m.type] ?? b.bottom.plates[0] : b.bottom.emptyPlate, box.w, box.h), box.x, box.y)
      if (!m) return
      center(out, kit, m.name, box.x + (w >> 1), box.y, kit.art.light, v.reserve ? w - 6 : 92)
      const icon = kit.art.types[m.typeName]
      if (icon && !v.reserve) blit(out, cut(icon, 0, 3, icon.width, 9), box.x + 18, box.y + 13)
      const tone = ppTone(m.pp, m.max)
      const ink = tone === 'full' ? kit.art.light : { ...kit.art.light, ink: tone === 'half' ? '#f8e038' : tone === 'low' ? '#f8a030' : '#f85048' }
      const pp = `PP ${m.pp}/${m.max}`
      write(out, b.fonts.small, pp, box.x + w - 16 - textW(b.fonts.small, pp), box.y + 11, ink)
      if (m.disabled) dim(out, box)
    })
    v.reserve?.forEach((r, k) => {
      const box = at(geo.reserve[k].x, geo.reserve[k].y, geo.reserve[k].w, geo.reserve[k].h)
      blit(out, fitPlate(r.on ? b.bottom.targetAlly : b.bottom.emptyPlate, box.w, box.h, 8), box.x, box.y)
      center(out, kit, r.name, box.x + 27, box.y + 4, kit.art.light, 50)
      boxes[4 + k] = r.name ? box : null
    })
    backAt()
  } else {
    const n = v.labels.length
    const cols2 = v.columns ?? 2
    const w = cols2 === 3 ? 74 : v.back ? 112 : 127
    boxes = v.labels.map((label, i) => {
      if (!label) return null
      const rows2 = n > 2
      const box = rows2 ? at(1 + (i % cols2) * (w + 1), Math.floor(i / cols2) * 24, w, 24) : at(1 + i * (w + 1), 12, w, 24)
      blit(out, fitPlate(v.foe[i] ? b.bottom.targetFoe : b.bottom.targetAlly, box.w, box.h), box.x, box.y)
      center(out, kit, label, box.x + (w >> 1), box.y + 4, kit.art.light, w - 16)
      if (v.disabled[i]) dim(out, box)
      return box
    })
    if (v.back) backAt()
  }
  const chosen = v.kind === 'moves' && v.cursor === UNYS_ON_BACK ? back : boxes[v.cursor]
  if (chosen) frameCursor(out, kit, chosen)
  return { img: out, boxes, back }
}

export const unysWrap = (kit: UnysKit, text: string): string[] => wrapDs(kit.font, text, 240)
