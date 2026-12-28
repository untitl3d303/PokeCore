// La roulette de l'Arcade sur les images de la ROM : décompte, 16 cases, curseur que le joueur arrête.
import { ARCADE_CELLS, ARCADE_TICK, ARCADE_TIMER, ARCADE_WIDTH, type ArcadeArt, type ArcadeSide, type ArcadeState } from '@shared/sinnohArcade'
import type { DsTowerAsk } from '@shared/sinnohFrontierFlow'
import { tr } from '@shared/lang/tr'
import { loadImage } from '../gameText'
import type { Pen } from '../sinnohSealsDraw'
import { dsFont, screen, type View } from '../sinnohSealsScreen'
import type { HostDeps } from './types'

type Ask = <T = number>(req: DsTowerAsk) => Promise<T>

const COUNT = 32 // animations « 3 », « 2 », « 1 » : 32 à 34
const CURSOR = 35
const COUNT_MS = 800 // (supposé)
const SHOWN_MS = 1500
const center = (cell: number): { x: number; y: number } => ({ x: 68 + 40 * (cell % ARCADE_WIDTH), y: 36 + 40 * Math.floor(cell / ARCADE_WIDTH) })

/** Case où le curseur est arrêté ; null = pas d'écran (le jeu tire la case). */
export async function arcadeScreen(d: HostDeps, ask: Ask, state: ArcadeState): Promise<number | null> {
  const scene = d.scene?.()
  const art = await ask<ArcadeArt | null>({ op: 'arcadeart' })
  if (!scene || !art) return null
  const [board, wheel] = await Promise.all([art.board, art.wheel].map(loadImage))
  const tiles = await Promise.all(art.tiles.map((frames) => Promise.all(frames.map(async (f) => ({ ...f, img: await loadImage(f.url) })))))
  const icons = new Map<number, HTMLImageElement>()
  await Promise.all([...state.mine, ...state.theirs].map(async (m) => {
    const url = await window.api.getDsMonIcon(m.num)
    if (url) icons.set(m.num, await loadImage(url))
  }))
  const font = await dsFont()
  const help = tr('Clic ou A : arrêter la roulette.', 'Click or A: stop the game board.')
  let result: number | null = null
  let timer = 0

  await screen(scene, (close, _go, redraw) => {
    const from = performance.now()
    const spinAt = from + 3 * COUNT_MS
    let cursor = state.start
    let moved = spinAt
    let stopped = 0 // instant de l'arrêt

    const stop = (): void => {
      if (stopped || performance.now() < spinAt) return
      stopped = performance.now()
      result = cursor
    }

    const sprite = (pen: Pen, anim: number, cell: number, now: number): void => {
      const frames = tiles[anim]
      if (!frames?.length) return
      const f = frames[Math.floor(now / (8 * ARCADE_TICK)) % frames.length]
      const c = center(cell)
      pen.g.drawImage(f.img, c.x + f.x, c.y + f.y)
    }

    const side = (pen: Pen, team: ArcadeSide[], x: number): void => {
      team.forEach((m, i) => {
        const icon = icons.get(m.num)
        if (icon) pen.g.drawImage(icon, 0, 0, 32, 32, x - 16, 30 + 40 * i, 32, 32)
      })
    }

    timer = window.setInterval(() => {
      const now = performance.now()
      if (stopped) {
        if (now - stopped >= SHOWN_MS) close()
      } else if (now >= spinAt) {
        if (now - moved >= Math.max(ARCADE_TICK, state.step)) {
          moved = now
          cursor = state.random ? Math.floor(Math.random() * ARCADE_CELLS) : (cursor + 1) % ARCADE_CELLS
        }
        if (now - spinAt >= ARCADE_TIMER) stop()
      }
      redraw()
    }, ARCADE_TICK)

    const view: View = {
      help,
      spots: () => [],
      paint: (pen) => {
        const now = performance.now()
        const counting = now < spinAt
        pen.g.drawImage(now - from < COUNT_MS / 2 ? board : wheel, 0, 0)
        for (let i = 0; i < ARCADE_CELLS; i++) {
          const anim = counting ? COUNT + Math.min(2, Math.floor((now - from) / COUNT_MS)) : stopped ? state.grid[cursor] : state.grid[i]
          sprite(pen, anim, i, now)
        }
        if (!counting) sprite(pen, CURSOR, cursor, now)
        side(pen, state.mine, 20)
        side(pen, state.theirs, 236)
      },
      click: () => {
        stop()
        return true
      },
      act: () => stop(),
      back: () => undefined
    }
    return view
  }, font, { help })
  window.clearInterval(timer)
  return result
}
