// Dessin de l'épreuve de danse : à gauche la scène (meneur devant, trois suiveurs au fond) et la rangée des
// temps ; à droite les quatre boutons.
import type { FontData } from '@shared/battleUi'
import { textW } from '@shared/dsImg'
import { tr } from '@shared/lang/tr'
import { turnBeats, type JudgedStep } from '@shared/sinnohContestDance'
import type { DanceArt, DanceOpen } from '@shared/sinnohContestDanceShow'
import { loadImage } from './gameText'
import { fit, put, wrap } from './sinnohContestScene'
import type { Pen } from './sinnohSealsDraw'

const R = 256
export const SPOTS: [number, number][] = [[128, 96], [44, 40], [128, 40], [212, 40]] // meneur, puis suiveurs
const MARK_Y = [176, 168, 176, 184] // rangée des temps, par place
const BUBBLES: [number, number][] = [[128, 66], [44, 66], [128, 62], [212, 66]]
/** Boutons : haut, devant, gauche, droite (dans l'écran de droite). */
export const BUTTONS = [[88, 0, 80, 80], [88, 96, 80, 80], [8, 40, 80, 80], [168, 40, 80, 80]] as const
const LABELS: [number, number][] = [[128, 26], [128, 122], [48, 66], [208, 66]]
export const QUIT = { x: 452, y: 176, w: 58, h: 15 }

export type DancePics = { [K in Exclude<keyof DanceArt, 'markers' | 'bubbles'>]: HTMLImageElement } & {
  markers: HTMLImageElement[][]
  bubbles: HTMLImageElement[]
  fronts: HTMLImageElement[]
}

export async function loadDancePics(open: DanceOpen): Promise<DancePics> {
  const load = (src: string): Promise<HTMLImageElement> => (src ? loadImage(src).catch(() => new Image()) : Promise.resolve(new Image()))
  const all = (list: string[]): Promise<HTMLImageElement[]> => Promise.all(list.map(load))
  const a = open.art
  const [stage, touch, title, shadow, spot, cursor, you, star] = await all([a.stage, a.touch, a.title, a.shadow, a.spot, a.cursor, a.you, a.star])
  const [markers, bubbles, fronts] = await Promise.all([Promise.all(a.markers.map(all)), all(a.bubbles), all(open.mons.map((m) => m.front))])
  return { stage, touch, title, shadow, spot, cursor, you, star, markers, bubbles, fronts }
}

export interface Dancer {
  who: number
  move?: { dir: number; age: number } // dernier pas
  mark?: { points: number; age: number }
  total: number
}

export interface DanceFrame {
  dancers: Dancer[] // par place
  layout: number
  beat: number // ms
  marks: { step: JudgedStep; place: number; kind: number }[] // sur la rangée des temps
  cursor?: number // 0 à 1 dans le tour
  banner: string
  box?: string // message en cours (cache la rangée)
  count?: number // décompte avant le tour
  pulse: boolean
  pressed: number // bouton enfoncé, -1 aucun
  left?: number // pas encore permis au joueur ; absent : ce n'est pas à lui
}

// Geste d'un pas : saut, avancée, ou glissade penchée ; aller-retour sur la durée d'un temps.
function gesture(dir: number, age: number, beat: number): { x: number; y: number; tilt: number } {
  const span = Math.min(420, beat * 0.8)
  if (age >= span) return { x: 0, y: 0, tilt: 0 }
  const w = Math.sin((age / span) * Math.PI)
  if (dir === 0) return { x: 0, y: -w * 18, tilt: 0 }
  if (dir === 1) return { x: 0, y: w * 12, tilt: 0 }
  const side = dir === 2 ? -1 : 1
  return { x: side * w * 16, y: 0, tilt: side * w * 0.12 }
}

export function paintDance(pen: Pen, pics: DancePics, font: FontData | null, open: DanceOpen, f: DanceFrame): void {
  const { g } = pen
  g.clearRect(0, 0, 512, 192)
  if (pics.stage.width) g.drawImage(pics.stage, 0, 0)
  else { g.fillStyle = '#e870c8'; g.fillRect(0, 0, 256, 192) }
  g.globalAlpha = 0.55
  put(pen, pics.spot, SPOTS[0][0], 56)
  g.globalAlpha = 1
  // les suiveurs d'abord : le meneur passe devant
  for (const place of [1, 2, 3, 0]) {
    const d = f.dancers[place]
    if (!d) continue
    const [x, y] = SPOTS[place]
    g.globalAlpha = 0.4
    put(pen, pics.shadow, x, y + 30)
    g.globalAlpha = 1
    const m = d.move ? gesture(d.move.dir, d.move.age, f.beat) : { x: 0, y: 0, tilt: 0 }
    const img = pics.fronts[d.who]
    if (img?.width) {
      g.save()
      g.translate(Math.round(x + m.x), Math.round(y + m.y))
      g.rotate(m.tilt)
      g.drawImage(img, -img.width / 2, -img.height / 2)
      g.restore()
    }
    if (d.who === 0) put(pen, pics.you, x, y - 34 + (f.pulse ? -2 : 0))
  }
  // noms et points par-dessus les images
  f.dancers.forEach((d, place) => {
    const [x] = SPOTS[place]
    const y = place ? 66 : 120
    const label = `${open.mons[d.who]?.name ?? ''} ${d.total}`
    // un cartouche derrière le nom : le meneur, devant, ne le brouille plus
    const w = Math.min(80, font ? textW(font, label) : label.length * 6) + 6
    g.fillStyle = 'rgba(248,248,248,.85)'
    g.fillRect(Math.round(x - w / 2), y + 1, Math.round(w), 14)
    fit(pen, font, label, x, y, 80, 1, d.who === 0 ? '#c01858' : '#283858', '#f8f8f8')
  })
  f.dancers.forEach((d, place) => {
    if (!d.mark || d.mark.age > 650) return
    const [x, y] = BUBBLES[place]
    const up = Math.min(6, d.mark.age / 25)
    const rank = 2 - d.mark.points // parfait, bon, raté
    put(pen, pics.bubbles[rank], x, y - up)
    if (d.mark.points === 2) put(pen, pics.star, x + 30, y - up - 10)
    pen.text(open.labels.marks[rank] ?? '', x, y - up - 8, 1, '#383838', '#f8f8f8')
  })
  if (f.box === undefined) {
    const width = turnBeats(f.layout) === 16 ? 256 : 240
    const left = (256 - width) / 2
    const slot = Math.floor(256 / (turnBeats(f.layout) * 2))
    for (const m of f.marks) {
      const x = left + slot * m.step.slot
      const img = pics.markers[m.step.dir]?.[m.kind]
      if (img?.width) put(pen, img, x, MARK_Y[m.place])
      else { g.fillStyle = ['#e83828', '#4890e8', '#48a850', '#e8c828'][m.step.dir]; g.fillRect(x - 3, MARK_Y[m.place] - 3, 6, 6) }
    }
    if (f.cursor !== undefined) {
      const x = left + f.cursor * width
      if (pics.cursor.width) put(pen, pics.cursor, x, 176)
      else { g.fillStyle = '#20d820'; g.fillRect(Math.round(x), 160, 1, 32) }
    }
    if (f.banner) {
      pen.panel(8, 136, 240, 16)
      fit(pen, font, f.banner, 128, 137, 232, 1)
    }
  } else {
    pen.panel(4, 144, 248, 46)
    const lines = f.box.split('\n').flatMap((l) => wrap(font, l, 236)).slice(0, 3)
    lines.forEach((line, i) => fit(pen, font, line, 10, (lines.length > 2 ? 146 : 152) + i * (lines.length > 2 ? 14 : 17), 236))
  }
  if (f.count) {
    pen.panel(116, 96, 24, 20)
    pen.text(String(f.count), 128, 98, 1, '#c01858', '#f8f8f8')
  }
  // écran de droite : les quatre boutons
  if (pics.touch.width) g.drawImage(pics.touch, R, 0)
  else {
    g.fillStyle = '#f870b8'
    g.fillRect(R, 0, 256, 192)
    BUTTONS.forEach(([x, y, w, h], i) => pen.panel(R + x + 6, y + 6, w - 12, h - 12, ['#f87868', '#78b0f8', '#78d890', '#f8d858'][i]))
  }
  BUTTONS.forEach(([x, y, w, h], i) => {
    if (f.pressed === i) {
      g.fillStyle = 'rgba(255,255,255,.55)'
      g.beginPath()
      g.ellipse(R + x + w / 2, y + h / 2 - 4, w / 2 - 6, h / 2 - 12, 0, 0, Math.PI * 2)
      g.fill()
    }
    pen.text(open.labels.buttons[i] ?? '', R + LABELS[i][0], LABELS[i][1], 1, '#f8f8f8', '#303040')
  })
  // battement : repère visible même sans le son
  g.fillStyle = f.pulse ? '#f8f8f8' : '#c83888'
  g.beginPath()
  g.arc(R + 128, 88, f.pulse ? 6 : 4, 0, Math.PI * 2)
  g.fill()
  if (f.left !== undefined) {
    pen.panel(R + 4, 174, 64, 16)
    pen.text(`× ${f.left}`, R + 36, 175, 1)
  }
}

/** Tableau des points, à la place des boutons. */
export function paintResults(pen: Pen, pics: DancePics, font: FontData | null, open: DanceOpen, notes: number[]): void {
  pen.panel(R + 24, 16, 208, 160)
  fit(pen, font, open.labels.contest, R + 128, 24, 196, 1)
  ;[0, 1, 2, 3].sort((a, b) => notes[b] - notes[a]).forEach((w, k) => {
    put(pen, pics.fronts[w], R + 44, 56 + k * 24, false, 0.3)
    fit(pen, font, open.mons[w].name, R + 62, 48 + k * 24, 116, 0, w === 0 ? '#c01858' : undefined)
    pen.text(String(notes[w]), R + 216, 48 + k * 24, 2)
  })
  pen.text(tr('A : terminer', 'A: finish'), R + 128, 154, 1)
}
