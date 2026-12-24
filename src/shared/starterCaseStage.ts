// Composition d'une image de l'écran de choix (logique pure : la fenêtre et les tests la partagent).
import { blit, canvas, fill, textW, write, type Img } from './dsImg'
import { dialog, menuBox } from './dsBoxes'
import { DS_DIALOG, DS_MENU, type DsUi } from './dsUi'
import { CASE_H, CASE_W, type StarterArt } from './starterCase'

export interface CaseStage {
  view: 'open' | 'zoom' | 'table'
  frame: number // image de l'ouverture ou du rapprochement
  cursor: number | null // Ball désignée
  wobble: number // image du balancement
  bob: number // hauteur du curseur
  preview: { i: number; grow: number; frame: number } | null // grow : 0 sur la Ball, 1 au centre
  page: { lines: string[]; shown: number; waiting: boolean } | null
  menu: { options: string[]; cursor: number } | null
}

export const initialCase = (): CaseStage => ({ view: 'open', frame: 0, cursor: null, wobble: 0, bob: 0, preview: null, page: null, menu: null })

const DIALOG_MAX = 342
const BORDER = 8
const TEXT_X = 12
/** Pointe du curseur au-dessus de chaque Ball. */
const CURSOR_RISE = 26

export const caseX = (width: number): number => Math.floor((width - CASE_W) / 2)

export function ballAt(art: StarterArt<Img>, i: number): { x: number; y: number } {
  const b = art.balls[i]
  return { x: b.x + b.frames[0].width / 2, y: b.y + b.frames[0].height / 2 }
}

/** Ball sous le point (pixels de l'image) ; -1 ailleurs. */
export function ballHit(art: StarterArt<Img>, x: number, y: number, width: number): number {
  return art.balls.findIndex((_, i) => {
    const p = ballAt(art, i)
    return Math.abs(x - caseX(width) - p.x) <= 20 && Math.abs(y - p.y) <= 20
  })
}

function menuPlace(ui: DsUi<Img>, options: string[], width: number): { x: number; y: number; w: number; h: number } {
  const w = Math.ceil((2 * BORDER + TEXT_X + Math.max(...options.map((o) => textW(ui.fonts.system, o))) + 4) / 8) * 8
  const h = options.length * DS_MENU.lineHeight + 2 * BORDER
  const right = Math.floor((width + Math.min(width, DIALOG_MAX)) / 2)
  return { x: right - w, y: DS_DIALOG.box.y - h, w, h }
}

export function caseMenuHit(ui: DsUi<Img>, options: string[], x: number, y: number, width: number): number {
  const m = menuPlace(ui, options, width)
  const i = Math.floor((y - m.y - BORDER) / DS_MENU.lineHeight)
  return x >= m.x && x < m.x + m.w && i >= 0 && i < options.length ? i : -1
}

// agrandi au plus proche voisin, centré sur (cx, cy)
function stamp(dst: Img, src: Img, cx: number, cy: number, k: number): void {
  const w = Math.max(1, Math.round(src.width * k))
  const h = Math.max(1, Math.round(src.height * k))
  const out = canvas(w, h)
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const s = (Math.min(src.height - 1, Math.floor(y / k)) * src.width + Math.min(src.width - 1, Math.floor(x / k))) * 4
      out.rgba.set(src.rgba.subarray(s, s + 4), (y * w + x) * 4)
    }
  blit(dst, out, Math.round(cx - w / 2), Math.round(cy - h / 2))
}

export function composeCase(art: StarterArt<Img>, ui: DsUi<Img>, st: CaseStage, arrow: number, width: number): Img {
  const out = canvas(width, CASE_H)
  // au-delà du décor (ciel, côtés d'un écran large) : la couleur sombre qui entoure la mallette dans la ROM
  const side = (Math.floor(art.base.height / 2) * art.base.width) * 4
  fill(out, 0, 0, width, CASE_H, art.base.rgba.subarray(side, side + 3))
  const ox = caseX(width)
  if (st.view !== 'table') {
    const list = st.view === 'open' ? art.open : art.zoom
    blit(out, list[Math.min(list.length - 1, st.frame)], ox, 0)
  } else {
    blit(out, art.base, ox, 0)
    art.balls.forEach((b, i) => blit(out, b.frames[i === st.cursor && !st.preview ? st.wobble % b.frames.length : 0], ox + b.x, b.y))
    if (st.preview) {
      const from = ballAt(art, st.preview.i)
      const g = st.preview.grow
      const x = ox + from.x + (CASE_W / 2 - from.x) * g
      const y = from.y + (CASE_H / 2 - 24 - from.y) * g
      stamp(out, art.ring, x, y, Math.max(0.1, g))
      stamp(out, art.creatures[st.preview.i], x, y, Math.max(0.1, g))
    } else if (st.cursor !== null) {
      const p = ballAt(art, st.cursor)
      stamp(out, art.cursor, ox + p.x, p.y - CURSOR_RISE + st.bob, 1)
    }
  }
  drawTalk(out, ui, st, arrow, width)
  return out
}

/** Boîte de dialogue (lettre à lettre) et menu Oui / Non, posés sur l’image. */
export function drawTalk(out: Img, ui: DsUi<Img>, st: Pick<CaseStage, 'page' | 'menu'>, arrow: number, width: number): void {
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
  if (st.menu) {
    const m = menuPlace(ui, st.menu.options, width)
    const box = menuBox(ui, m.w, m.h)
    st.menu.options.forEach((o, i) => write(box, ui.fonts.system, o, BORDER + TEXT_X, BORDER + i * DS_MENU.lineHeight, ui.fonts.dialog))
    blit(box, ui.frames.cursor, BORDER, BORDER + st.menu.cursor * DS_MENU.lineHeight)
    blit(out, box, m.x, m.y)
  }
}
