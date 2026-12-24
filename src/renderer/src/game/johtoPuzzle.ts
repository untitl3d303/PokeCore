// Puzzle de dalles des Ruines d'Alpha : l'écran du bas de la DS dans une fenêtre 4:3 par-dessus le jeu.
// Souris : glisser pour déplacer, cliquer pour tourner. Clavier : flèches, A pour prendre ou poser, R pour tourner,
// Retour pour lâcher ou quitter. Quitter ne change rien à la partie.
import { canPlace, inGrid, move, rotate, solved, tileAt, type PuzzleArt, type PuzzleTile } from '@shared/johtoPuzzle'
import { tr } from '@shared/lang/tr'
import { audio } from '../audio'
import { isBackKey, isPaused, setControlsPaused } from './controls'
import { isConfirmKey, menuDirection, moveCursor } from './menuNav'
import type MapScene from './MapScene'
import { CELL, drawPuzzle, GRID_X, loadImages, QUIT, type PuzzleImages, type PuzzleView } from './johtoPuzzleDraw'

const ASK_MS = 15000
const TURN_MS = 130
const FLASH_MS = 250
const HOLD_MS = 160 // au-delà, l'appui est une prise et non un clic
const TURN_KEYS = [82, 33, 34] // R, ou les gâchettes de la manette

const within = <T>(work: Promise<T>, ms: number): Promise<T | null> =>
  Promise.race([work.catch(() => null), new Promise<null>((done) => setTimeout(() => done(null), ms))])

export async function playJohtoPuzzle(scene: MapScene, n: number): Promise<number> {
  const host = scene.game.canvas?.parentElement
  const art = host ? await within(window.api.johtoScene({ kind: 'puzzle', n }), ASK_MS) : null
  const img = art ? await within(loadImages(art), ASK_MS) : null
  if (!host || !art || !img) return -1
  if (!scene.sys.isActive()) return 0
  return open(scene, host, art, img)
}

const div = (css: string, text = ''): HTMLDivElement => {
  const d = document.createElement('div')
  d.style.cssText = css
  d.textContent = text
  return d
}

function open(scene: MapScene, host: HTMLElement, art: PuzzleArt, img: PuzzleImages): Promise<number> {
  if (getComputedStyle(host).position === 'static') host.style.position = 'relative'
  const box = div('position:absolute;inset:0;z-index:40;background:rgba(0,0,0,.85);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;padding:8px;container-type:size;user-select:none')
  const frame = div('position:relative;width:min(100cqw - 16px, (100cqh - max(100px, 6cqw + 40px)) * 4 / 3);aspect-ratio:4/3')
  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = 192
  canvas.style.cssText = 'width:100%;height:100%;image-rendering:pixelated;touch-action:none;cursor:pointer'
  const hint = div('max-width:min(100%, max(640px, 48cqw));color:#fff;font:clamp(14px, 1.15cqw, 22px)/1.35 monospace;text-align:center', art.hint)
  const keys = div('color:#aaa;font:clamp(11px, .8cqw, 15px) monospace;text-align:center', tr('Glisser : déplacer. Clic : tourner. Clavier : flèches, A prendre ou poser, R tourner, Retour quitter.', 'Drag to move, click to turn. Keys: arrows, A pick or drop, R turn, Back to quit.'))
  frame.appendChild(canvas)
  box.append(hint, frame, keys)
  host.appendChild(box)
  const g = canvas.getContext('2d')!
  const wasPaused = isPaused()
  setControlsPaused(true)
  const play = (se: number): void => void (se >= 0 && audio.playSe(se))

  return new Promise<number>((resolve) => {
    let tiles: PuzzleTile[] = art.start.map((t) => ({ ...t }))
    let cursor = { x: 2, y: 2 }
    let keyboard = false
    let held: PuzzleView['held'] = null
    let turning: PuzzleView['turning'] = null
    let press: { i: number; x: number; y: number; at: number } | null = null
    let ask: { no: boolean; el: HTMLDivElement } | null = null
    let white = 0
    let done = false
    let won = false
    let timer = 0

    const paint = (): void => drawPuzzle(g, img, art, { tiles, held, turning, white, cursor: keyboard && !won ? cursor : null })

    const finish = (result: number): void => {
      if (done) return
      done = true
      cancelAnimationFrame(timer)
      window.removeEventListener('keydown', onKey, true)
      window.removeEventListener('pointerup', onUp)
      scene.events.off('shutdown', leave)
      scene.events.off('destroy', leave)
      box.remove()
      setControlsPaused(wasPaused)
      resolve(result)
    }
    const leave = (): void => finish(won ? 1 : 0)

    // suite d'animation : `step` de 0 à 1, puis `then`
    const animate = (ms: number, step: (k: number) => void, then: () => void): void => {
      const start = performance.now()
      const tick = (): void => {
        if (done) return
        const k = Math.min(1, (performance.now() - start) / ms)
        step(k)
        paint()
        if (k < 1) timer = requestAnimationFrame(tick)
        else then()
      }
      tick()
    }
    const check = (): void => {
      if (won || !solved(tiles)) return paint()
      won = true
      held = null
      play(art.sounds.done)
      // les dalles blanchissent puis reviennent, et on les laisse un instant
      animate(FLASH_MS, (k) => (white = k), () =>
        animate(FLASH_MS, (k) => (white = 1 - k), () => animate(900, () => {}, () => finish(1))))
    }
    const busy = (): boolean => won || !!turning
    const turn = (i: number): void => {
      if (busy() || i < 0 || tiles[i].fixed) return
      play(art.sounds.turn)
      animate(TURN_MS, (k) => (turning = { i, k }), () => {
        turning = null
        tiles = rotate(tiles, i)
        check()
      })
    }
    const take = (i: number): void => {
      const t = tiles[i]
      held = { i, px: GRID_X + t.x * CELL + 16, py: t.y * CELL + 16, drop: { x: t.x, y: t.y } }
      play(art.sounds.pick)
    }
    const hover = (x: number, y: number): void => {
      if (held) held.drop = canPlace(tiles, held.i, x, y) ? { x, y } : null
    }
    // posée hors d'une case libre, la dalle retourne à sa place
    const release = (): void => {
      if (!held) return
      const { i, drop } = held
      const t = tiles[i]
      const moved = !!drop && (drop.x !== t.x || drop.y !== t.y)
      if (drop) tiles = move(tiles, i, drop.x, drop.y)
      held = null
      play(moved ? art.sounds.pick : art.sounds.back)
      check()
    }

    const quit = (): void => {
      if (ask || won) return
      held = null
      press = null
      play(art.sounds.select)
      const el = div('position:absolute;left:5%;right:5%;bottom:4%;background:#fff;color:#222;border:3px solid #567;border-radius:6px;padding:10px;font:clamp(14px, 1.15cqw, 22px) monospace;text-align:center', art.confirm)
      const row = div('display:flex;gap:16px;justify-content:center;margin-top:8px')
      for (const no of [false, true]) {
        const b = div('border:2px solid #567;border-radius:4px;padding:2px 14px;cursor:pointer', no ? tr('Non', 'No') : tr('Oui', 'Yes'))
        b.onclick = () => answer(no)
        row.appendChild(b)
      }
      el.appendChild(row)
      frame.appendChild(el)
      ask = { no: true, el }
      mark()
      paint()
    }
    const mark = (): void => {
      ask?.el.lastElementChild?.childNodes.forEach((b, k) => ((b as HTMLElement).style.background = (k === 1) === ask!.no ? '#ffe08a' : ''))
    }
    const answer = (no: boolean): void => {
      if (!ask) return
      ask.el.remove()
      ask = null
      play(art.sounds.select)
      if (!no) finish(0)
      else paint()
    }

    function onKey(e: KeyboardEvent): void {
      // la carte et les menus n'entendent rien tant que le puzzle est ouvert
      e.preventDefault()
      e.stopImmediatePropagation()
      const dir = menuDirection(e.keyCode)
      const confirm = isConfirmKey(e.keyCode)
      if (ask) {
        if (dir) {
          ask.no = dir === 'right' || dir === 'down'
          mark()
        } else if (confirm && !e.repeat) answer(ask.no)
        else if (isBackKey(e) && !e.repeat) answer(true)
        return
      }
      if (won) return
      if (dir) {
        keyboard = true
        press = null
        const next = moveCursor(cursor.y * 6 + cursor.x, dir, 36, 6)
        cursor = { x: next % 6, y: Math.floor(next / 6) }
        if (held) {
          held.px = GRID_X + cursor.x * CELL + 16
          held.py = cursor.y * CELL + 16
          hover(cursor.x, cursor.y)
        }
        paint()
      } else if (e.repeat) return
      else if (confirm) {
        keyboard = true
        if (busy()) return
        if (!held) {
          const i = tileAt(tiles, cursor.x, cursor.y)
          if (i >= 0 && !tiles[i].fixed) take(i)
          else play(art.sounds.back)
          if (held) hover(cursor.x, cursor.y)
          paint()
        } else if (held.drop) release()
        else play(art.sounds.back)
      } else if (TURN_KEYS.includes(e.keyCode)) {
        keyboard = true
        if (!held) turn(tileAt(tiles, cursor.x, cursor.y))
        else turn(held.i)
      } else if (isBackKey(e)) {
        if (!held) return quit()
        held = null
        play(art.sounds.back)
        paint()
      }
    }

    const point = (e: PointerEvent): { px: number; py: number } => {
      const r = canvas.getBoundingClientRect()
      return { px: ((e.clientX - r.left) * 256) / r.width, py: ((e.clientY - r.top) * 192) / r.height }
    }
    const cellAt = (px: number, py: number): { x: number; y: number } => ({ x: Math.floor((px - GRID_X) / CELL), y: Math.floor(py / CELL) })

    canvas.addEventListener('pointerdown', (e) => {
      if (ask || busy() || e.button !== 0) return
      const { px, py } = point(e)
      keyboard = false
      if (px >= QUIT.x && py >= QUIT.y) return quit()
      held = null
      const c = cellAt(px, py)
      const i = inGrid(c.x, c.y) ? tileAt(tiles, c.x, c.y) : -1
      press = i >= 0 && !tiles[i].fixed ? { i, x: px, y: py, at: performance.now() } : null
      if (press) canvas.setPointerCapture(e.pointerId)
      paint()
    })
    canvas.addEventListener('pointermove', (e) => {
      if (!press || ask || busy()) return
      const { px, py } = point(e)
      if (!held) {
        if (Math.hypot(px - press.x, py - press.y) < 3 && performance.now() - press.at < HOLD_MS) return
        take(press.i)
      }
      // même limites que le stylet : le centre reste dans la grille
      const x = Math.min(208, Math.max(48, Math.round(px)))
      const y = Math.min(176, Math.max(16, Math.round(py)))
      held!.px = x
      held!.py = y
      const c = cellAt(x, y)
      hover(c.x, c.y)
      paint()
    })
    function onUp(): void {
      const p = press
      press = null
      if (!p || ask || busy()) return
      if (held) release()
      else turn(p.i)
    }

    window.addEventListener('keydown', onKey, true)
    window.addEventListener('pointerup', onUp)
    scene.events.once('shutdown', leave)
    scene.events.once('destroy', leave)
    paint()
  })
}
