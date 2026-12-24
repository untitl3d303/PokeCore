// La table de Voltorbataille : toile, cadre de message du jeu, clavier et souris. Chaque appui est rendu à qui l'attend.
import { tr } from '@shared/lang/tr'
import { audio } from '../audio'
import { isBackKey } from './controls'
import { isConfirmKey, menuDirection } from './menuNav'
import { SCALE } from './johtoVoltorbDraw'

export type Input =
  | { k: 'confirm' | 'back' | 'memo' } | { k: 'dir'; dir: 'up' | 'down' | 'left' | 'right' }
  | { k: 'mark' | 'choose'; n: number } | { k: 'click'; x: number; y: number }

export const CLOSED = Symbol('table fermée')

const div = (css: string, text = ''): HTMLDivElement => {
  const d = document.createElement('div')
  d.style.cssText = css
  d.textContent = text
  return d
}

export type TableUi = ReturnType<typeof tableUi>

export function tableUi(host: HTMLElement, sounds: { select: number; decide: number }) {
  if (getComputedStyle(host).position === 'static') host.style.position = 'relative'
  const box = div('position:absolute;inset:0;z-index:40;background:rgba(0,0,0,.9);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;padding:8px;container-type:size;user-select:none')
  const canvas = document.createElement('canvas')
  canvas.width = 512 * SCALE
  canvas.height = 192 * SCALE
  canvas.style.cssText = 'width:min(100cqw - 16px, (100cqh - max(170px, 10.5cqw + 45px)) * 8 / 3);image-rendering:pixelated;cursor:pointer'
  const panel = div('width:min(100cqw - 16px, max(640px, 48cqw));height:9em;background:#fff;color:#222;border:3px solid #2a7;border-radius:6px;padding:8px;font:clamp(14px, 1.15cqw, 22px)/1.35 monospace;text-align:center;box-sizing:border-box;overflow:auto')
  const keys = div('color:#aaa;font:clamp(11px, .8cqw, 15px) monospace;text-align:center', tr('Clic : retourner. Clavier : flèches, A retourner, M mémo, V 1 2 3 marquer, Retour quitter.', 'Click to flip. Keys: arrows, A flip, M memo, V 1 2 3 mark, Back to quit.'))
  box.append(canvas, panel, keys)
  host.appendChild(box)
  let wait: ((i: Input | null) => void) | null = null
  let closed = false

  const play = (se: number): void => void (se >= 0 && audio.playSe(se))
  const say = (text: string): void => {
    panel.textContent = text
    panel.style.whiteSpace = 'pre-line'
  }
  const next = async (): Promise<Input> => {
    const input = await new Promise<Input | null>((done) => (closed ? done(null) : (wait = done)))
    if (!input) throw CLOSED
    return input
  }
  const feed = (i: Input): void => {
    const done = wait
    wait = null
    done?.(i)
  }
  const sleep = async (ms: number): Promise<void> => {
    await new Promise((done) => setTimeout(done, ms))
    if (closed) throw CLOSED
  }
  /** Attend un appui. */
  const press = async (): Promise<void> => {
    for (;;) {
      const i = await next()
      if (i.k === 'confirm' || i.k === 'back' || i.k === 'click') return
    }
  }
  /** Message du jeu, page après page. */
  const tell = async (text: string): Promise<void> => {
    for (const page of text.split(/[\r\f]/).filter((s) => s.trim())) {
      say(`${page}\n▼`)
      await press()
      play(sounds.select)
    }
  }
  /** Choix dans une liste ; Retour = dernier. */
  const choose = async (question: string, options: string[], start = 0): Promise<number> => {
    let at = start
    say(question)
    const row = div('display:flex;gap:10px;justify-content:center;flex-wrap:wrap;margin-top:8px')
    const buttons = options.map((label, n) => {
      const b = div('border:2px solid #2a7;border-radius:4px;padding:2px 12px;cursor:pointer', label)
      b.onclick = (e) => (e.stopPropagation(), feed({ k: 'choose', n }))
      return row.appendChild(b)
    })
    panel.appendChild(row)
    for (;;) {
      buttons.forEach((b, n) => (b.style.background = n === at ? '#ffe08a' : ''))
      const i = await next()
      if (i.k === 'dir') at = (at + (i.dir === 'right' || i.dir === 'down' ? 1 : options.length - 1)) % options.length
      else if (i.k === 'confirm' || i.k === 'choose' || i.k === 'back') {
        play(sounds.decide)
        return i.k === 'choose' ? i.n : i.k === 'back' ? options.length - 1 : at
      }
    }
  }
  const click = (e: MouseEvent): void => {
    const r = canvas.getBoundingClientRect()
    feed({ k: 'click', x: ((e.clientX - r.left) * 512) / r.width, y: ((e.clientY - r.top) * 192) / r.height })
  }
  canvas.addEventListener('click', click)
  panel.addEventListener('click', () => feed({ k: 'click', x: -1, y: -1 }))
  const onKey = (e: KeyboardEvent): void => {
    // la carte et les menus n'entendent rien tant que la table est ouverte
    e.preventDefault()
    e.stopImmediatePropagation()
    const dir = menuDirection(e.keyCode)
    if (dir) return feed({ k: 'dir', dir })
    if (e.repeat) return
    // par touche physique : les chiffres marchent aussi sur un clavier français sans Maj
    const digit = /^(?:Digit|Numpad)([0-3])$/.exec(e.code)?.[1]
    const mark = e.key.toLowerCase() === 'v' ? 0 : digit ? Number(digit) : -1
    if (mark >= 0) feed({ k: 'mark', n: mark })
    else if (e.key.toLowerCase() === 'm') feed({ k: 'memo' })
    else if (isConfirmKey(e.keyCode)) feed({ k: 'confirm' })
    else if (isBackKey(e)) feed({ k: 'back' })
  }
  window.addEventListener('keydown', onKey, true)

  /** La table se ferme : l'attente en cours s'interrompt. */
  const close = (): void => {
    closed = true
    const done = wait
    wait = null
    done?.(null)
  }
  const remove = (): void => {
    window.removeEventListener('keydown', onKey, true)
    box.remove()
  }
  /** Pendant un comptage : un appui le termine d'un coup. */
  const onSkip = (skip: (() => void) | null): void => void (wait = skip)
  const shown = (): string => panel.textContent ?? ''
  return { canvas, say, shown, next, press, tell, choose, sleep, play, onSkip, close, remove }
}
