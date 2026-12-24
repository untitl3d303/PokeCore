// Présentation de l'épreuve visuelle : les quatre {#Mon} habillés passent l'un après l'autre devant les juges
// et le public, avec leurs étoiles, puis les notes.
import { tr } from '@shared/lang/tr'
import type { FontData } from '@shared/battleUi'
import type { VisualEnd, VisualOpen } from '@shared/sinnohContestVisualShow'
import { fit, put, wrap } from './sinnohContestScene'
import { dressed, giveUpSpots, question, R, type VisualPics } from './sinnohContestVisualDraw'
import type { Pen } from './sinnohSealsDraw'
import type { View } from './sinnohSealsScreen'

const PAGE_MS = 4500
const STAR_MS = 180 // une étoile de plus

interface Slide { who?: number; text: string }

export interface ParadeDeps {
  open: VisualOpen
  end: VisualEnd
  pics: VisualPics
  font: FontData | null
  go: (v: View) => void
  done: () => void
  quit: () => void
  sfx: () => void
}

export function paradePhase({ open, end, pics, font, go, done, quit, sfx }: ParadeDeps): { view: View; tick: () => void } {
  const slides: Slide[] = [
    ...end.before.map((text) => ({ text })),
    ...end.entries.flatMap((e, who) => e.pages.map((text) => ({ who, text }))),
    ...end.after.map((text) => ({ text }))
  ]
  let at = 0
  let since = performance.now()
  let entered = since // entrée du {#Mon} en scène
  let asking = false
  let heard = 0

  const results = (): boolean => at >= slides.length
  const advance = (): void => {
    if (performance.now() - since < 120) return
    since = performance.now()
    const before = slides[at]?.who
    if (++at < slides.length && slides[at].who !== before) {
      entered = since
      heard = 0
    }
  }

  const stars = (who: number): { looks: number; dress: number } => {
    const e = end.entries[who]
    const shown = Math.max(0, Math.floor((performance.now() - entered - 600) / STAR_MS))
    return { looks: Math.min(e.looks, shown), dress: Math.max(0, Math.min(e.dress, shown - e.looks)) }
  }

  const row = (pen: Pen, kind: 0 | 1, n: number, max: number, label: string, y: number): void => {
    pen.panel(R + 24, y, 208, 40)
    pen.text(label, R + 34, y + 3)
    pen.text(`${n}`, R + 222, y + 3, 2)
    for (let i = 0; i < max; i++) {
      const x = R + 40 + i * 24
      pen.g.globalAlpha = i < n ? 1 : 0.15
      if (pics.sparkles[kind]?.width) put(pen, pics.sparkles[kind], x, y + 29, false, 0.6)
      else { pen.g.fillStyle = kind ? '#f870b0' : '#8850f0'; pen.g.fillRect(x - 4, y + 25, 8, 8) }
      pen.g.globalAlpha = 1
    }
  }

  const paint = (pen: Pen): void => {
    const { g } = pen
    g.clearRect(0, 0, 512, 192)
    if (pics.stage.width) g.drawImage(pics.stage, 0, 0)
    else { g.fillStyle = '#5858b8'; g.fillRect(0, 0, 256, 192) }
    if (pics.audience.width) g.drawImage(pics.audience, R, 0)
    else { g.fillStyle = '#283858'; g.fillRect(R, 0, 256, 192) }
    const slide = slides[at]
    const who = slide?.who
    if (who !== undefined) {
      const age = performance.now() - entered
      const x = 128 + Math.max(0, 1 - age / 400) * 180
      const y = 64 + open.yOffsets[who]
      dressed(pen, pics, who, x, y, end.entries[who].items)
      const s = stars(who)
      if (s.looks + s.dress > heard) {
        heard = s.looks + s.dress
        sfx()
      }
      // les éclats autour du {#Mon} : un par étoile gagnée
      for (let i = 0; i < s.looks + s.dress; i++) {
        const angle = (i * 5 * Math.PI) / 12 + i * 0.07
        const twinkle = 0.45 + 0.2 * Math.sin(age / 150 + i)
        put(pen, pics.sparkles[i < s.looks ? 0 : 1], 128 + Math.cos(angle) * (70 + (i % 3) * 12), 70 + Math.sin(angle) * 52, false, twinkle)
      }
      fit(pen, font, open.mons[who].name, R + 128, 14, 200, 1, who === 0 ? '#f888b8' : '#f8f8f8', '#303040')
      row(pen, 0, s.looks, 8, tr('Qualités', 'Condition'), 36)
      row(pen, 1, s.dress, 4, tr('Habillage', 'Dress-up'), 82)
      if (s.looks + s.dress === end.entries[who].looks + end.entries[who].dress) {
        pen.panel(R + 68, 130, 120, 24, '#f8f0c0')
        pen.text(`${tr('Note', 'Score')} : ${end.entries[who].note}`, R + 128, 134, 1)
      }
    }
    if (slide) {
      pen.panel(4, 144, 248, 46)
      const lines = slide.text.split('\n').flatMap((l) => wrap(font, l, 236)).slice(0, 3)
      lines.forEach((line, i) => fit(pen, font, line, 10, (lines.length > 2 ? 146 : 152) + i * (lines.length > 2 ? 14 : 17), 236))
      pen.panel(R + 190, 172, 60, 17, '#e8e8e8')
      fit(pen, font, open.labels.quit, R + 220, 173, 54, 1)
    } else {
      pen.panel(R + 24, 8, 208, 176)
      fit(pen, font, open.labels.contest, R + 128, 14, 196, 1)
      ;[0, 1, 2, 3].sort((a, b) => end.notes[b] - end.notes[a]).forEach((w, k) => {
        const e = end.entries[w]
        put(pen, pics.fronts[w], R + 46, 50 + k * 28, false, 0.34)
        fit(pen, font, open.mons[w].name, R + 66, 42 + k * 28, 100, 0, w === 0 ? '#c01858' : undefined)
        pen.text(`${e.looks} + ${e.dress}`, R + 196, 42 + k * 28, 2, '#787878')
        pen.text(String(end.notes[w]), R + 222, 42 + k * 28, 2)
      })
      pen.text(tr('A : terminer', 'A: finish'), R + 128, 160, 1)
    }
    if (asking) question(pen, [tr('Abandonner le concours ?', 'Give up the contest?'), tr('Rien ne sera perdu.', 'Nothing will be lost.')])
  }

  const ask = (): void => {
    asking = true
    const stay = (): void => {
      asking = false
      since = performance.now()
      go(view)
    }
    go({ spots: giveUpSpots, paint, help: '', act: (id) => (id === 'yes' ? quit() : stay()), back: stay })
  }

  const view: View = {
    help: '',
    spots: () => [],
    paint,
    act: () => undefined,
    back: () => (results() ? done() : ask()),
    click: (x, y) => {
      if (results()) done()
      else if (x >= R + 190 && x < R + 250 && y >= 172 && y < 189) ask()
      else advance()
      return true
    }
  }

  const tick = (): void => {
    if (!asking && !results() && performance.now() - since > PAGE_MS) advance()
  }

  return { view, tick }
}
