// Écran de choix du premier compagnon à Johto : la machine du labo et ses trois Balls (logique pure).
import { blit, canvas, fill, type Img } from './dsImg'
import type { DsUi } from './dsUi'
import { CASE_H, CASE_W } from './starterCase'
import { caseX, drawTalk, type CaseStage } from './starterCaseStage'

export interface JohtoCaseArt<I> {
  base: I // la machine sans la Ball de devant
  /** La Ball de devant : balancement, à poser en (x, y) sur `base`. */
  front: { x: number; y: number; frames: I[] }
  turn: I[] // la machine tourne d'un tiers de tour (à l'envers : l'autre sens)
  zoom: I[] // la caméra se rapproche de la Ball de devant
  confirm: I[] // petits sursauts pendant la question
  open: I[] // la Ball s'ouvre
  ring: I // rond de l'aperçu
  creatures: I[]
}

export interface JohtoCaseData<I> {
  art: JohtoCaseArt<I>
  /** Centres des trois Balls à l'image : devant, à droite, à gauche. */
  spots: { x: number; y: number }[]
  intro: string
  looks: (string | null)[] // « cette Ball contient… » ; null : créature remplacée au hasard
  asks: (string | null)[]
  names: string[]
  dex: number[]
  sounds: { turn: number; move: number; choose: number; open: number }
}

export type MachineView = 'idle' | 'turn' | 'zoom' | 'confirm' | 'open'

export interface MachineStage extends Pick<CaseStage, 'page' | 'menu'> {
  view: MachineView
  frame: number
  preview: { i: number; grow: number } | null
  flash: number // 0 à 1 : fondu au blanc après le choix
}

export const initialMachine = (): MachineStage => ({ view: 'idle', frame: 0, preview: null, flash: 0, page: null, menu: null })

// le rond se tient à gauche : la Ball regardée reste visible
const RING_Y = 66
const RING_SCALE = 0.66
const ringX = (width: number): number => Math.max(54, Math.floor(width / 2) - 117)

/** Place (0 devant, 1 à droite, 2 à gauche) de la Ball `ball` quand `cursor` est devant. */
export const slotOf = (ball: number, cursor: number): number => (ball - cursor + 3) % 3

/** Place de Ball sous le point (pixels de l'image) ; -1 ailleurs. */
export function spotHit(spots: { x: number; y: number }[], x: number, y: number, width: number): number {
  return spots.findIndex((p) => Math.abs(x - caseX(width) - p.x) <= 24 && Math.abs(y - p.y) <= 22)
}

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

export function composeMachine(art: JohtoCaseArt<Img>, ui: DsUi<Img>, st: MachineStage, arrow: number, width: number): Img {
  const out = canvas(width, CASE_H)
  fill(out, 0, 0, width, CASE_H, art.base.rgba.subarray(0, 3))
  const ox = caseX(width)
  const at = (list: Img[]): Img => list[Math.max(0, Math.min(list.length - 1, st.frame))]
  if (st.view === 'idle') {
    blit(out, art.base, ox, 0)
    const f = art.front.frames
    blit(out, f[st.frame % f.length], ox + art.front.x, art.front.y)
  } else {
    const list = st.view === 'confirm' ? art.confirm : art[st.view]
    blit(out, st.view === 'confirm' ? list[st.frame % list.length] : at(list), ox, 0)
  }
  if (st.preview) {
    const k = Math.max(0.1, st.preview.grow)
    stamp(out, art.ring, ringX(width), RING_Y, k * RING_SCALE)
    stamp(out, art.creatures[st.preview.i], ringX(width), RING_Y, k)
  }
  drawTalk(out, ui, st, arrow, width)
  if (st.flash > 0) {
    const a = Math.min(1, st.flash)
    for (let i = 0; i < out.rgba.length; i++) if ((i & 3) !== 3) out.rgba[i] += (255 - out.rgba[i]) * a
  }
  return out
}
