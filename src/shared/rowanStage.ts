// Ce que montre le discours de Sinnoh, sur un seul écran large, et sa composition pixel par pixel.
// La console a deux écrans : la Ball de celui du bas vient ici à côté du professeur. Les positions sont celles
// d'une scène de 256 pixels, centrée ; les fonds se prolongent sur les côtés.
import { dialog, menuBox } from './dsBoxes'
import { blit, canvas, textW, write, type Img } from './dsImg'
import { DS_DIALOG, DS_MENU, type DsUi } from './dsUi'
import { BALL_AT, type Hop } from './rowanCreature'
import type { RowanArt } from './rowanIntro'

/** Glissement qui dégage la place d'un menu. */
export const CENTRE_SHIFT = 48
/** Glissement du professeur qui laisse la place à la Ball. */
export const BALL_SHIFT = -56

export interface Layer {
  a: number // opacité 0 à 1
  x: number // décalage vers la droite
  frame?: number // image de course
  shrink?: number // image de rétrécissement
}
export interface Menu {
  options: string[]
  cursor: number
  x: number // coin du cadre, pixels DS
  y: number
  w: number
}
export interface Stage {
  veil: number // noir posé sur l'écran (0 à 1)
  flash: number // blanc de la Ball
  bg: number
  prof: Layer
  rival: Layer
  boy: Layer
  girl: Layer
  ball: { frame: number; a: number } | null
  hint: string | null // aide au-dessus de la Ball
  /** sx, sy : taille (1 = normale) ; dance : poses en boucle, jouées par l'écran. */
  creature: (Hop & { a: number; frame?: number; to?: readonly number[]; sx?: number; sy?: number; dance?: boolean }) | null
  page: { lines: string[]; shown: number; waiting: boolean } | null
  block: { lines: string[]; x: number; y: number; ink: 'light' | 'dark'; a: number } | null
  menu: Menu | null
}

const OUT: Layer = { a: 0, x: 0 }
export const initialStage = (): Stage => ({
  veil: 1, flash: 0, bg: 0, prof: OUT, rival: OUT, boy: OUT, girl: OUT,
  ball: null, hint: null, creature: null, page: null, block: null, menu: null
})

export const SCREEN = { w: 256, h: 192 } as const
/** La boîte de dialogue s'élargit jusque-là, pas plus : le texte reste court. */
const DIALOG_MAX = 342
/** Bord gauche de la scène de 256 pixels dans une image large de `width`. */
export const sceneX = (width: number): number => Math.floor((width - SCREEN.w) / 2)
const BORDER = 8
const TEXT_X = 12

export const menuHeight = (options: string[]): number => options.length * DS_MENU.lineHeight + 2 * BORDER
/** Numéro du choix sous le point (pixels de la scène) ; -1 ailleurs. */
export function menuHit(m: Menu, x: number, y: number): number {
  const i = Math.floor((y - m.y - BORDER) / DS_MENU.lineHeight)
  return x >= m.x && x < m.x + m.w && i >= 0 && i < m.options.length ? i : -1
}

const BALL_TINT = [230, 140, 214] // couleur de sortie de Ball

// couche posée avec une opacité (mélange avec ce qui est dessous)
function blend(dst: Img, src: Img, x: number, y: number, a: number, tint = 0, to: readonly number[] = BALL_TINT): void {
  if (a <= 0) return
  for (let r = 0; r < src.height; r++) {
    const dy = y + r
    if (dy < 0 || dy >= dst.height) continue
    for (let c = 0; c < src.width; c++) {
      const dx = x + c
      const s = (r * src.width + c) * 4
      if (!src.rgba[s + 3] || dx < 0 || dx >= dst.width) continue
      const d = (dy * dst.width + dx) * 4
      for (let k = 0; k < 3; k++) {
        const v = src.rgba[s + k] + (to[k] - src.rgba[s + k]) * tint
        dst.rgba[d + k] = Math.round(v * a + dst.rgba[d + k] * (1 - a))
      }
      dst.rgba[d + 3] = 255
    }
  }
}

// voile uni sur tout l'écran (noir ou blanc)
function wash(dst: Img, level: number, a: number): void {
  if (a <= 0) return
  for (let i = 0; i < dst.rgba.length; i += 4) for (let k = 0; k < 3; k++) dst.rgba[i + k] = Math.round(dst.rgba[i + k] * (1 - a) + level * a)
}

function drawMenu(dst: Img, ui: DsUi<Img>, m: Menu): void {
  const out = menuBox(ui, m.w, menuHeight(m.options))
  const font = ui.fonts.system
  m.options.forEach((o, i) => write(out, font, o, BORDER + TEXT_X, BORDER + i * DS_MENU.lineHeight, ui.fonts.dialog))
  blit(out, ui.frames.cursor, BORDER, BORDER + m.cursor * DS_MENU.lineHeight)
  blit(dst, out, m.x, m.y)
}

/** Cadre assez large pour les choix (multiple de 8). */
export function menuWidth(ui: DsUi<Img>, options: string[]): number {
  return Math.ceil((2 * BORDER + TEXT_X + Math.max(...options.map((o) => textW(ui.fonts.system, o))) + 4) / 8) * 8
}

// image agrandie ou réduite comme la console : le point le plus proche, sans lissage
function resized(src: Img, sx: number, sy: number): Img {
  if (sx === 1 && sy === 1) return src
  const out = canvas(Math.max(1, Math.round(src.width * sx)), Math.max(1, Math.round(src.height * sy)))
  for (let y = 0; y < out.height; y++)
    for (let x = 0; x < out.width; x++) {
      const s = (Math.floor(((y + 0.5) * src.height) / out.height) * src.width + Math.floor(((x + 0.5) * src.width) / out.width)) * 4
      out.rgba.set(src.rgba.subarray(s, s + 4), (y * out.width + x) * 4)
    }
  return out
}

// fond de 256 pixels au milieu ; ses colonnes du bord, unies, remplissent les côtés (gardé : il ne change presque jamais)
const backs = new WeakMap<Img, Img>()
function backdrop(src: Img, width: number): Img {
  const had = backs.get(src)
  if (had?.width === width) return { ...had, rgba: had.rgba.slice() }
  const out = canvas(width, SCREEN.h)
  const ox = sceneX(width)
  for (let y = 0; y < SCREEN.h; y++)
    for (let x = 0; x < width; x++) {
      const s = (y * src.width + Math.min(src.width - 1, Math.max(0, x - ox))) * 4
      out.rgba.set(src.rgba.subarray(s, s + 4), (y * width + x) * 4)
    }
  backs.set(src, out)
  return { ...out, rgba: out.rgba.slice() }
}

// Ball et son bouton, un pixel sur deux : elle remplissait un écran, elle tient à côté du professeur
const BALL = 80
const balls = new WeakMap<Img, Img>()
function smallBall(art: RowanArt<Img>, frame: number): Img {
  const button = art.ball[frame]
  let out = balls.get(button)
  if (out) return out
  const big = blit(blit(canvas(SCREEN.w, SCREEN.h), art.ballBack, 0, 0), button, 0, 0)
  out = canvas(BALL, BALL)
  for (let y = 0; y < BALL; y++)
    for (let x = 0; x < BALL; x++) {
      if ((x - 39.5) ** 2 + (y - 39.5) ** 2 > 39.6 ** 2) continue
      const s = ((16 + y * 2) * big.width + 48 + x * 2) * 4
      out.rgba.set(big.rgba.subarray(s, s + 4), (y * BALL + x) * 4)
    }
  balls.set(button, out)
  return out
}

/** L'écran, large de `width` pixels (256 ou plus). `arrow` : image de la flèche « suite ». */
export function compose(art: RowanArt<Img>, ui: DsUi<Img>, st: Stage, arrow: number, width: number = SCREEN.w): Img {
  const out = backdrop(art.top[st.bg], width)
  const ox = sceneX(width)
  const person = (l: Layer, frames: Img[], shrink?: Img[]): void => {
    const img = l.shrink !== undefined && shrink ? shrink[l.shrink] : frames[l.frame ?? 0]
    blend(out, img, ox + l.x, 0, l.a)
  }
  person(st.girl, art.girl, art.girlShrink)
  person(st.boy, art.boy, art.boyShrink)
  person(st.prof, [art.professor])
  person(st.rival, [art.rival])
  if (st.ball) blend(out, smallBall(art, st.ball.frame), ox + BALL_AT.x - BALL / 2, BALL_AT.y - BALL / 2, st.ball.a)
  if (st.hint) {
    const font = ui.fonts.system
    write(out, font, st.hint, ox + BALL_AT.x - Math.floor(textW(font, st.hint) / 2), BALL_AT.y - BALL / 2 - 20, { ...ui.fonts.dialog, paper: null })
  }

  if (st.block) {
    const layer = canvas(SCREEN.w, SCREEN.h)
    const t = st.block.ink === 'light' ? { ink: '#f8f8f8', shadow: ui.fonts.dialog.ink, paper: null } : ui.fonts.dialog
    st.block.lines.forEach((l, i) => write(layer, ui.fonts.system, l, st.block!.x, st.block!.y + i * DS_MENU.lineHeight, { ...t, paper: null }))
    blend(out, layer, ox, 0, st.block.a)
  }
  if (st.page) {
    let left = st.page.shown
    const lines = st.page.lines.map((l) => {
      const part = [...l].slice(0, Math.max(0, left)).join('')
      left -= [...l].length
      return part
    })
    const box = canvas(Math.min(width, DIALOG_MAX), DS_DIALOG.box.h)
    dialog(ui, box, lines, 0, 0, st.page.waiting ? arrow : undefined)
    blit(out, box, Math.floor((width - box.width) / 2), DS_DIALOG.box.y)
  }
  if (st.menu) drawMenu(out, ui, { ...st.menu, x: ox + st.menu.x })

  wash(out, 248, st.flash)
  const c = st.creature
  if (c) blend(out, resized(c.frame === undefined ? art.creature : art.creatures![c.frame], c.sx ?? 1, c.sy ?? 1), ox + c.x, c.y, c.a, c.tint, c.to)
  wash(out, 0, st.veil)
  return out
}
