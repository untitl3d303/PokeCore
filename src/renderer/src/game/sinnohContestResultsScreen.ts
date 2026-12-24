// Résultats d'un concours : le tableau de la ROM dont les barres montent épreuve par épreuve, puis le gagnant.
import { tr } from '@shared/lang/tr'
import { entryOf, type ResultsOpen } from '@shared/sinnohContestGame'
import { audio } from '../audio'
import type MapScene from './MapScene'
import { loadImage } from './gameText'
import { fit, put } from './sinnohContestScene'
import type { Pen } from './sinnohSealsDraw'
import { screen, type SealFont } from './sinnohSealsScreen'

const START_MS = 700
const PHASE_MS = 1500
const R = 256 // écran de droite
const COLORS = ['#f04880', '#3890f0', '#30c058'] // visuelle, danse, capacités

type Here = { group: number; index: number } | null | undefined

export async function resultsScreen(scene: MapScene, open: ResultsOpen, font: SealFont, here?: Here): Promise<void> {
  const load = (src: string): Promise<HTMLImageElement> => (src ? loadImage(src).catch(() => new Image()) : Promise.resolve(new Image()))
  const [stage, board, spot, audience, ...fronts] = await Promise.all([open.art.stage, open.art.board, open.art.spot, open.art.audience, ...open.mons.map((m) => m.front)].map(load))
  const sfx = (id: number): void => void (id >= 0 && audio.playSe(id))
  if (open.art.music >= 0) void audio.playSong(open.art.music, { loop: true })
  const end = START_MS + open.bars.length * PHASE_MS + 600
  let t0 = performance.now()
  let heard = -1
  let cheered = false
  let timer = 0
  const age = (): number => performance.now() - t0

  const paint = (pen: Pen): void => {
    const { g } = pen
    g.clearRect(0, 0, 512, 192)
    if (board.width) g.drawImage(board, 0, 0)
    else { g.fillStyle = '#68a8e8'; g.fillRect(0, 0, 256, 192) }
    const done = age() >= end
    const order = [0, 1, 2, 3].sort((a, b) => open.totals[b] - open.totals[a] || (a === open.winner ? -1 : b === open.winner ? 1 : 0))
    open.mons.forEach((m, who) => {
      const y = entryOf(who) * 32 + 8
      put(pen, fronts[who], 27, y + 13, false, 0.4)
      fit(pen, font, m.name, 50, y + 3, 160, 0, who === 0 ? '#c01858' : undefined)
      let x = 48
      open.bars.forEach((bar, p) => {
        const grow = Math.min(1, Math.max(0, (age() - START_MS - p * PHASE_MS) / (PHASE_MS * 0.8)))
        const w = Math.round(bar[who] * grow)
        g.fillStyle = COLORS[p]
        g.fillRect(x, y + 19, w, 6)
        x += w
      })
      if (done) pen.text(`${order.indexOf(who) + 1}`, 232, y - 2, 1, '#205038', '#a0f8c0')
    })
    // légende des couleurs sous le tableau
    ;[tr('Visuelle', 'Visual'), tr('Danse', 'Dance'), tr('Capacités', 'Acting')].forEach((label, p) => {
      pen.panel(8 + p * 82, 150, 78, 20)
      g.fillStyle = COLORS[p]
      g.fillRect(12 + p * 82, 156, 8, 8)
      fit(pen, font, label, 52 + p * 82, 152, 56, 1)
    })
    if (!done) {
      if (audience.width) g.drawImage(audience, R, 0)
      else { g.fillStyle = '#283858'; g.fillRect(R, 0, 256, 192) }
    } else {
      if (stage.width) g.drawImage(stage, R, 0)
      else { g.fillStyle = '#5858b8'; g.fillRect(R, 0, 256, 192) }
      if (spot.width) {
        g.globalAlpha = 0.45
        g.drawImage(spot, 0, 48, 256, 96, R, 0, 256, 144)
        g.globalAlpha = 1
      }
      put(pen, fronts[open.winner], R + 128, 96)
      pen.panel(R + 24, 150, 208, 38, '#f8f0c0')
      fit(pen, font, tr('Gagnant', 'Winner') + ' : ' + open.labels.winner, R + 128, 153, 196, 1, '#c01858')
      fit(pen, font, open.mons[open.winner].trainer, R + 128, 169, 196, 1)
    }
    pen.panel(R + 24, 4, 208, 38)
    fit(pen, font, open.labels.contest, R + 128, 7, 196, 1)
    fit(pen, font, open.labels.rank, R + 128, 23, 196, 1)
  }

  await screen(scene, (close, _go, redraw) => {
    const next = (): void => {
      if (age() >= end + 400) close()
      else if (age() < end) t0 = performance.now() - end
    }
    timer = window.setInterval(() => {
      const phase = Math.floor((age() - START_MS) / PHASE_MS)
      if (phase > heard && phase < open.bars.length) {
        heard = phase
        sfx(open.art.rise)
      }
      if (!cheered && age() >= end) {
        cheered = true
        if (open.art.fanfare >= 0) void audio.playSong(open.art.fanfare, { loop: false })
      }
      redraw()
    }, 50)
    return { spots: () => [], paint, act: () => undefined, back: next, click: () => (next(), true) }
  }, font, { width: 512, help: tr('Résultats du concours : A ou clic pour continuer.', 'Contest results: A or click to continue.') })
  window.clearInterval(timer)
  audio.stopSong(200)
  if (here) void audio.restoreMapMusic(here.group, here.index)
}
