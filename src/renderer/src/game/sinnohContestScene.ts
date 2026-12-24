// Scène commune des épreuves de concours (écran du haut) : public, juges, participants, {#Mon}, cœurs et message.
import { textW, wrapDs } from '@shared/dsImg'
import type { FontData } from '@shared/battleUi'
import type { ShowArt, ShowMon } from '@shared/sinnohContestShow'
import { loadImage } from './gameText'
import type { Pen } from './sinnohSealsDraw'

export interface ScenePics {
  stage: HTMLImageElement
  box: HTMLImageElement
  panels: HTMLImageElement
  title: HTMLImageElement
  movesBg: HTMLImageElement
  judgesBg: HTMLImageElement
  judges: HTMLImageElement[]
  booths: HTMLImageElement[]
  heart: HTMLImageElement
  bigHeart: HTMLImageElement
  marks: HTMLImageElement[]
  types: HTMLImageElement[]
  fronts: HTMLImageElement[]
}

export async function loadScenePics(art: ShowArt, mons: ShowMon[]): Promise<ScenePics> {
  const load = (src: string): Promise<HTMLImageElement> => (src ? loadImage(src).catch(() => new Image()) : Promise.resolve(new Image()))
  const all = (list: string[]): Promise<HTMLImageElement[]> => Promise.all(list.map(load))
  const [stage, box, panels, title, movesBg, judgesBg, heart, bigHeart] = await all([art.stage, art.box, art.panels, art.title, art.movesBg, art.judgesBg, art.heart, art.bigHeart])
  const [judges, booths, marks, types, fronts] = await Promise.all([all(art.judges), all(art.booths), all(art.marks), all(art.types), all(mons.map((m) => m.front))])
  return { stage, box, panels, title, movesBg, judgesBg, heart, bigHeart, judges, booths, marks, types, fronts }
}

/** Image posée par son centre ; une image absente ne dessine rien. */
export function put(pen: Pen, img: HTMLImageElement | undefined, x: number, y: number, flip = false, scale = 1): void {
  if (!img?.width) return
  const { g } = pen
  g.save()
  g.translate(Math.round(x), Math.round(y))
  g.scale(flip ? -scale : scale, scale)
  g.drawImage(img, -Math.floor(img.width / 2), -Math.floor(img.height / 2))
  g.restore()
}

/** Texte resserré s'il dépasse la place prévue. */
export function fit(pen: Pen, font: FontData | null, s: string, x: number, y: number, max: number, align = 0, ink?: string, shadow?: string): void {
  const w = font ? textW(font, s) : s.length * 6
  if (w <= max) return pen.text(s, x, y, align, ink, shadow)
  pen.g.save()
  pen.g.translate(x, 0)
  pen.g.scale(max / w, 1)
  pen.text(s, 0, y, align, ink, shadow)
  pen.g.restore()
}

export const wrap = (font: FontData | null, s: string, max: number): string[] => (font ? wrapDs(font, s, max) : s.split('\n'))

export interface Stage {
  order: number[] // participants, dans l'ordre de passage
  totals: number[]
  voltage: number[]
  names: string[]
  text: string
  who?: number // en scène
  move?: number // catégorie de son attaque : donne son mouvement
  judge?: number // juge mis en avant
  mark?: 'up' | 'down' | 'max'
  hearts?: number // cœurs qui s'envolent
  age: number // millisecondes depuis le début du moment
  enter: number // millisecondes depuis l'entrée en scène
  more: boolean // le message attend
}

// Mouvement du {#Mon} en scène selon la catégorie de l'attaque : élan, balancement, sauts, volte-face, secousse.
function motion(type: number, t: number): { x: number; y: number; flip: boolean } {
  if (t > 900) return { x: 0, y: 0, flip: false }
  const w = Math.sin((t / 900) * Math.PI * (type === 4 ? 14 : 4))
  if (type === 0) return { x: w * 26, y: 0, flip: false }
  if (type === 1) return { x: w * 10, y: -Math.abs(w) * 5, flip: false }
  if (type === 2) return { x: 0, y: -Math.abs(w) * 22, flip: false }
  if (type === 3) return { x: 0, y: -Math.abs(w) * 6, flip: w < 0 }
  return { x: w * 5, y: 0, flip: false }
}

export function paintStage(pen: Pen, pics: ScenePics, font: FontData | null, s: Stage): void {
  const { g } = pen
  if (pics.stage.width) g.drawImage(pics.stage, 0, 0)
  else { g.fillStyle = '#5858b8'; g.fillRect(0, 0, 256, 192) }
  for (let j = 0; j < 3; j++) {
    const x = 96 + j * 32
    put(pen, pics.booths[j], x, 32)
    const hop = s.judge === j && s.age < 400 ? -Math.abs(Math.sin((s.age / 400) * Math.PI * 2)) * 5 : 0
    put(pen, pics.judges[j], x, 40 + hop)
    // ferveur : les cinq logements en haut de la loge du juge
    for (let k = 0; k < Math.min(5, s.voltage[j]); k++) {
      if (pics.heart.width) put(pen, pics.heart, x - 11 + k * 5.5, 11)
      else { g.fillStyle = '#e83828'; g.fillRect(Math.round(x - 13 + k * 5.5), 9, 4, 4) }
    }
    if (s.judge === j) {
      pen.frame({ id: '', x: x - 17, y: 0, w: 34, h: 65 }, '#f8d830')
      if (s.mark) put(pen, pics.marks[s.mark === 'up' ? 0 : s.mark === 'down' ? 1 : 2], x, s.age < 300 ? 66 : 68)
    }
  }
  if (s.who !== undefined) {
    const img = pics.fronts[s.who]
    const slide = Math.max(0, 1 - s.enter / 300) * 110
    const m = motion(s.move ?? -1, s.enter - 300)
    put(pen, img, 172 + slide + (s.move === undefined ? 0 : m.x), 106 + (s.move === undefined ? 0 : m.y), s.move !== undefined && m.flip)
  }
  // cœurs qui montent autour du {#Mon}
  const n = Math.min(12, s.hearts ?? 0)
  if (n && s.age < 900)
    for (let i = 0; i < n; i++) {
      const x = 172 + (i - (n - 1) / 2) * Math.min(18, 130 / n)
      const big = pics.bigHeart.width > 0
      put(pen, big ? pics.bigHeart : pics.heart, x, 90 - (s.age / 900) * 20 - (i % 2) * 6, false, big ? 0.5 : 1)
    }
  if (pics.box.width) g.drawImage(pics.box, 0, 144, 256, 48, 0, 144, 256, 48)
  else pen.panel(80, 144, 176, 48)
  if (pics.panels.width) g.drawImage(pics.panels, 0, 0, 80, 192, 0, 0, 80, 192)
  s.order.forEach((who, k) => {
    const y = k * 48
    if (!pics.panels.width) pen.panel(0, y, 80, 48, '#b8e8f8')
    fit(pen, font, s.names[who] ?? '', 6, y + 8, 68, 0, who === 0 ? '#c01858' : '#283858', '#f8f8f8')
    put(pen, pics.heart, 14, y + 32)
    pen.text(String(s.totals[who]), 22, y + 24, 0, '#283858', '#f8f8f8')
    if (who === s.who) pen.frame({ id: '', x: 1, y: y + 1, w: 79, h: 46 }, '#f8d830')
  })
  const lines = s.text.split('\n').slice(0, 3)
  const top = lines.length > 2 ? 146 : 152
  lines.forEach((line, i) => fit(pen, font, line, 87, top + i * (lines.length > 2 ? 14 : 17), 160))
  if (s.more && Math.floor(s.age / 400) % 2 === 0) {
    g.fillStyle = '#e83828'
    for (let i = 0; i < 4; i++) g.fillRect(243 + i, 180 + i, 8 - 2 * i, 1)
  }
}
