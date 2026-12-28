// « Bande sous le combat » de l'habillage DS (menu, attaques, message) : géométrie et dessin, pixels de la console.
// La bande fait 256x48 ; plus large ou plus haute, le fond est prolongé et les boutons restent groupés, au centre.
import type { FontData } from './battleUi'
import { dialog } from './dsBoxes'
import { backButton, cursor, fit, moveButton } from './dsButtons'
import { blit, canvas, fill, inkBox, label, rgb, shorten, textW, type Box, type Img } from './dsImg'
import { fillFit } from './pixelFit'
import { ppTone, type DsText, type DsType, type DsUi } from './dsUi'

export const BAND = { w: 256, h: 48 }

export type DsChip = 'fight' | 'bag' | 'team' | 'run'

export const actionBox = (i: number): Box => ({ x: 3 + i * 63, y: 4, w: 61, h: 40 })
export const moveBox = (i: number): Box => ({ x: 2 + (i % 2) * 92, y: 2 + (i >> 1) * 23, w: 90, h: 21 })
export const MOVE_TEXT_Y = 3
export const MOVE_CURSOR_ARM = 9
/** Panneau de droite : un seul axe, deux pixels entre icône, PP et retour. */
export const PANEL = { x: 187, w: 69, icon: 1, pp: 15, back: { x: 189, y: 31, w: 65, h: 16 } }

/**
 * Agrandissement de la bande dans un emplacement : entier, sans jamais dépasser sa largeur (l'écran de combat couperait
 * les boutons) ; ce qui reste est rempli par le fond prolongé.
 */
export const dockFit = (width: number, height: number, dpr: number): { k: number; cols: number; rows: number } => fillFit(width, height, dpr, BAND.w, BAND.h, width)

/** Ce que la bande dépasse de son emplacement, en pixels CSS : elle est calée en bas, donc elle mange le bas de la scène. */
export function dockOver(width: number, height: number, dpr: number): number {
  const f = dockFit(width, height, dpr)
  return Math.max(0, (f.rows * f.k) / dpr - height)
}

/**
 * De combien remonter les cadres du joueur (pixels CSS) pour que le plus bas reste entier au-dessus de la bande.
 * bottom : sous le bas de la scène de la console (négatif = au-dessus), en pixels de console ; u : pixels CSS par pixel de console.
 */
export const boxLift = (bottom: number, over: number, u: number): number => Math.max(0, bottom * u + over)

/** Où tombe la bande de 256x48 dans une image plus grande : au centre. */
export const dockOrigin = (dst: { width: number; height: number }): { x: number; y: number } => ({ x: Math.floor((dst.width - BAND.w) / 2), y: Math.floor((dst.height - BAND.h) / 2) })

const move = (b: Box, o: { x: number; y: number }): Box => ({ ...b, x: b.x + o.x, y: b.y + o.y })

/** Couleur de l'intérieur du cadre de PV : la plus présente de son image. */
function frameFill(box: Img): number[] {
  const count = new Map<number, number>()
  for (let i = 0; i < box.rgba.length; i += 4) {
    if (!box.rgba[i + 3]) continue
    const c = (box.rgba[i] << 16) | (box.rgba[i + 1] << 8) | box.rgba[i + 2]
    count.set(c, (count.get(c) ?? 0) + 1)
  }
  const best = [...count].sort((p, q) => q[1] - p[1])[0]?.[0] ?? 0x6b735a
  return [best >> 16, (best >> 8) & 255, best & 255]
}

/** Fond de la bande : uni, la couleur de l'intérieur du cadre de PV (choix du joueur). */
export function drawBand(ui: DsUi<Img>, dst: Img, top = 0, height = dst.height): void {
  fill(dst, 0, top, dst.width, height, frameFill(ui.health.boxes.player))
}

/** Encre estompée : à mi-chemin du fond du bouton (choix refusé par le jeu). */
function faded(t: DsText, button: Img, x: number, y: number): DsText {
  const o = (y * button.width + x) * 4
  const mix = (css: string): string =>
    '#' + rgb(css).map((v, i) => ((v + button.rgba[o + i]) >> 1).toString(16).padStart(2, '0')).join('')
  return { ink: mix(t.ink), shadow: mix(t.shadow), paper: t.paper && mix(t.paper) }
}

export interface DockAction {
  chip: DsChip // couleur du bouton
  text: string
  disabled?: boolean
}

// Un libellé trop large passe sur deux lignes (coupé à un espace), puis dans la police système.
function actionLabel(ui: DsUi<Img>, dst: Img, a: DockAction, b: Box, ink: DsText): void {
  const max = b.w - 8
  const words = a.text.split(' ')
  const fits = (font: FontData, list: string[]): boolean => list.every((l) => textW(font, l) <= max)
  const two = words.length > 1 ? [words[0], words.slice(1).join(' ')] : null
  const font = fits(ui.fonts.subscreen, [a.text]) || (two && fits(ui.fonts.subscreen, two)) ? ui.fonts.subscreen : ui.fonts.system
  if (fits(font, [a.text])) label(dst, font, a.text, ink, b.x, b.w, b.y + 13)
  else (two ?? [a.text]).forEach((l, i) => label(dst, font, shorten(font, l, max), ink, b.x, b.w, b.y + 5 + i * 16))
}

export function drawActions(ui: DsUi<Img>, dst: Img, list: DockAction[], selected: number, o = dockOrigin(dst)): Img {
  list.slice(0, 4).forEach((a, i) => {
    const b = move(actionBox(i), o)
    const chip = fit(ui.action.chips[a.chip], b.w, b.h)
    blit(dst, chip, b.x, b.y)
    const t = ui.action.labels[a.chip]
    actionLabel(ui, dst, a, b, a.disabled ? faded(t, chip, b.w >> 1, b.h >> 1) : t)
  })
  cursor(ui, dst, move(actionBox(selected), o))
  return dst
}

export interface DockMove {
  name: string
  type: DsType
  pp: number
  max: number
  disabled?: boolean
}

/** PP sur le fond de la bande : encre de la ROM sur un fond clair (HeartGold) ; sur un fond foncé (Platine), blanc ou teinte claire. */
export function ppInk(ui: DsUi<Img>, pp: number, max: number): DsText {
  const tone = ppTone(pp, max)
  const t = ui.moves.pp[tone]
  const [r, g, b] = frameFill(ui.health.boxes.player)
  if (r * 0.3 + g * 0.6 + b * 0.1 > 150) return t
  return tone === 'full' ? { ...ui.health.name, shadow: '#000000' } : { ...t, ink: t.shadow, shadow: '#000000' }
}

export function drawMoves(ui: DsUi<Img>, dst: Img, moves: (DockMove | null)[], selected: number, back: string, o = dockOrigin(dst), ink: DsText = ui.moves.pp.full, font: FontData = ui.fonts.system): Img {
  for (let i = 0; i < 4; i++) {
    const b = move(moveBox(i), o)
    const m = moves[i]
    const button = moveButton(ui, m?.type ?? null, b.w)
    blit(dst, button, b.x, b.y)
    const t = m?.disabled ? faded(ink, button, b.w >> 1, 5) : ink
    label(dst, font, m ? shorten(font, m.name, b.w - 10) : '-', t, b.x, b.w, b.y + MOVE_TEXT_Y)
  }
  // Panneau de l'attaque choisie : type, PP restants, retour.
  const m = moves[selected]
  if (m) {
    const icon = ui.types[m.type]
    const at = inkBox(icon)
    blit(dst, icon, o.x + PANEL.x + Math.floor((PANEL.w - at.w) / 2) - at.x, o.y + PANEL.icon)
    label(dst, ui.fonts.system, `PP ${m.pp}/${m.max}`, ppInk(ui, m.pp, m.max), o.x + PANEL.x, PANEL.w, o.y + PANEL.pp)
  }
  const at = move(PANEL.back, o)
  blit(dst, backButton(ui, at.w), at.x, at.y)
  label(dst, ui.fonts.system, back, ui.health.name, at.x, at.w, at.y + 1)
  // case 4 : le curseur est sur RETOUR
  cursor(ui, dst, move(selected === 4 ? PANEL.back : moveBox(selected), o), MOVE_CURSOR_ARM)
  return dst
}

/** La bande entière, prête à afficher : `cols` x `rows` pixels de console (au moins 256x48). */
export type DockContent =
  | { kind: 'message'; lines: string[]; arrow?: number }
  | { kind: 'actions'; list: DockAction[]; selected: number }
  | { kind: 'moves'; moves: (DockMove | null)[]; selected: number; back: string }

export function composeDock(ui: DsUi<Img>, cols: number, rows: number, c: DockContent): Img {
  const out = canvas(cols, rows)
  drawBand(ui, out)
  if (c.kind === 'actions') drawActions(ui, out, c.list, c.selected)
  else if (c.kind === 'moves') drawMoves(ui, out, c.moves, c.selected, c.back)
  else dialog(ui, out, c.lines, dockOrigin(out).y, 0, c.arrow)
  return out
}
