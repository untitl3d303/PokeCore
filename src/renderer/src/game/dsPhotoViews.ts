// Portrait accroché et album du photographe : la photo est redessinée à partir de sa description.
import { tr } from '@shared/lang/tr'
import { shownDay, type PortraitView, type ShotView } from '@shared/dsPhoto'
import { loadImage } from './gameText'
import type MapScene from './MapScene'
import { put } from './sinnohContestScene'
import type { Pen, Spot } from './sinnohSealsDraw'
import { screen, type SealFont, type View } from './sinnohSealsScreen'

const load = (src: string): Promise<HTMLImageElement> => (src ? loadImage(src).catch(() => new Image()) : Promise.resolve(new Image()))
const CLOSE: Spot = { id: 'close', x: 188, y: 171, w: 62, h: 19 }
const PREV: Spot = { id: 'prev', x: 6, y: 171, w: 24, h: 19 }
const NEXT: Spot = { id: 'next', x: 80, y: 171, w: 24, h: 19 }

function backdrop(pen: Pen, img: HTMLImageElement | undefined, fill: string): void {
  if (img?.width) return void pen.g.drawImage(img, 0, 0)
  pen.g.fillStyle = fill
  pen.g.fillRect(0, 0, 256, 192)
}

function closeButton(pen: Pen): void {
  pen.panel(CLOSE.x, CLOSE.y, CLOSE.w, CLOSE.h, '#e8e8e8')
  pen.text(tr('Fermer', 'Close'), CLOSE.x + CLOSE.w / 2, CLOSE.y + 2, 1)
}

export async function portraitScreen(scene: MapScene, p: PortraitView, font: SealFont): Promise<void> {
  const [front, background] = await Promise.all([load(p.front), load(p.background)])
  const pics = new Map(await Promise.all(Object.entries(p.accessories).map(async ([id, src]) => [Number(id), await load(src)] as const)))
  await screen(scene, (close) => ({
    spots: () => [CLOSE],
    act: close,
    back: close,
    paint: (pen) => {
      backdrop(pen, background, '#f870d0')
      if (!p.framed) pen.panel(64, 26, 128, 132, '#ffffff', '#b08830')
      const [cx, cy] = [128, (p.framed ? 113 : 96) + p.yOffset] // 113 : place du {#Mon} dans le fond posé en haut à 28
      put(pen, front, cx, cy)
      for (const it of p.items) put(pen, pics.get(it.id), cx + it.x, cy + it.y)
      pen.panel(32, 4, 192, 20)
      pen.text(p.title ?? p.name, 128, 6, 1)
      pen.panel(4, 160, 180, 30)
      pen.text(`${p.name} · ${p.trainer}`, 10, 160)
      pen.text([shownDay(p.date), p.backdropName].filter(Boolean).join(' · '), 10, 174)
      closeButton(pen)
    }
  }), font, { help: tr('A, Retour ou clic : fermer.', 'A, Back or click: close.') })
}

/** Les photos une par page ; `start` : la première montrée. */
export async function albumScreen(scene: MapScene, shots: ShotView[], font: SealFont, start = 0): Promise<void> {
  const fronts = await Promise.all(shots.map((s) => Promise.all(s.team.map((m) => load(m.front)))))
  let page = Math.min(Math.max(0, start), Math.max(0, shots.length - 1))
  const turn = (step: number): void => void (page = (page + step + shots.length) % Math.max(1, shots.length))
  await screen(scene, (close) => {
    const view: View = {
      spots: () => (shots.length > 1 ? [CLOSE, PREV, NEXT] : [CLOSE]),
      act: (id) => (id === 'close' ? close() : turn(id === 'next' ? 1 : -1)),
      back: close,
      arrows: (dir) => {
        if (dir !== 'left' && dir !== 'right') return false
        turn(dir === 'right' ? 1 : -1)
        return true
      },
      paint: (pen) => {
        backdrop(pen, undefined, '#306078')
        const shot = shots[page]
        if (!shot) {
          pen.panel(32, 76, 192, 24)
          pen.text(tr('L’album est vide.', 'The album is empty.'), 128, 80, 1)
          return closeButton(pen)
        }
        pen.panel(8, 4, 240, 34)
        pen.text(shot.place || tr('Lieu inconnu', 'Unknown place'), 128, 6, 1)
        pen.text(shownDay(shot.date), 128, 20, 1)
        pen.panel(8, 42, 240, 124, '#d8f0c0', '#ffffff')
        shot.team.forEach((m, i) => {
          const lead = i === shot.follower
          const at = lead ? 0 : i - (shot.follower !== undefined && i > shot.follower ? 1 : 0)
          if (lead) put(pen, fronts[page][i], 128, 112)
          else put(pen, fronts[page][i], 34 + (at % 5) * 47, 66, false, 0.6)
          if (lead) pen.text(m.name, 128, 150, 1)
        })
        if (shots.length > 1) {
          for (const [s, dir] of [[PREV, -1], [NEXT, 1]] as const) {
            pen.panel(s.x, s.y, s.w, s.h)
            pen.arrow(s.x + 12, s.y + 9, dir)
          }
          pen.panel(32, 171, 46, 19)
          pen.text(`${page + 1}/${shots.length}`, 55, 173, 1)
        }
        closeButton(pen)
      }
    }
    return view
  }, font, { help: tr('Flèches : tourner les pages. A ou Retour : fermer.', 'Arrows: turn pages. A or Back: close.') })
}
