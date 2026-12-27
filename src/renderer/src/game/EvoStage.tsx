// Scène d'évolution en plein écran : la console agrandie par un nombre entier de points d'écran, et le dessin
// prolongé jusqu'aux bords de la fenêtre (rien n'est étiré, pas de bandes).
import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { Img } from '@shared/dsImg'
import { coverFit } from '@shared/pixelFit'
import { tr } from '@shared/lang/tr'
import { isBackKey } from './controls'
import { isConfirmKey } from './menuNav'

export interface ConsoleView {
  cols: number // largeur et hauteur du dessin, en points de console
  rows: number
  css: (n: number) => number // n points de console en pixels CSS
}

const measure = (w: number, h: number): ConsoleView => {
  const dpr = window.devicePixelRatio || 1
  const { k, cols, rows } = coverFit(window.innerWidth, window.innerHeight, dpr, w, h)
  return { cols, rows, css: (n) => (n * k) / dpr }
}

function useConsoleView(w: number, h: number): ConsoleView {
  const [view, setView] = useState(() => measure(w, h))
  useEffect(() => {
    const on = (): void => setView(measure(w, h))
    window.addEventListener('resize', on)
    return () => window.removeEventListener('resize', on)
  }, [w, h])
  return view
}

interface Props {
  screen: [number, number] // écran de la console
  fps: number
  /** Une image : avance la scène ; rend le dessin à la taille demandée, ou null quand elle est finie. */
  tick: () => ((cols: number, rows: number) => Img) | null
  box?: (view: ConsoleView) => ReactNode // boîte de texte posée en bas, hors du dessin
  onCancel: () => void
  keys: boolean // false : une fenêtre par-dessus prend les touches
  children?: ReactNode
}

export default function EvoStage({ screen, fps, tick, box, onCancel, keys, children }: Props) {
  const view = useConsoleView(screen[0], screen[1])
  const canvas = useRef<HTMLCanvasElement>(null)
  const live = useRef({ tick, view })
  live.current = { tick, view }

  useEffect(() => {
    let raf = 0
    let last = performance.now()
    const frame = 1000 / fps
    let acc = frame
    let draw: ((cols: number, rows: number) => Img) | null = null
    let painted = ''
    const loop = (now: number): void => {
      acc = Math.min(acc + now - last, frame * 4)
      last = now
      let moved = false
      let ended = false
      while (acc >= frame && !ended) {
        acc -= frame
        const next = live.current.tick()
        if (next) (draw = next), (moved = true)
        else ended = true
      }
      const { cols, rows } = live.current.view
      const el = canvas.current
      if (el && draw && (moved || painted !== `${cols}x${rows}`)) {
        painted = `${cols}x${rows}`
        if (el.width !== cols) el.width = cols
        if (el.height !== rows) el.height = rows
        const img = draw(cols, rows)
        el.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(img.rgba), cols, rows), 0, 0)
      }
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [fps])

  useEffect(() => {
    if (!keys) return
    const key = (e: KeyboardEvent): void => {
      if (!isConfirmKey(e.keyCode) && !isBackKey(e) && e.key.toLowerCase() !== 'b') return
      e.preventDefault()
      e.stopImmediatePropagation()
      if (isBackKey(e) || e.key.toLowerCase() === 'b') onCancel()
    }
    window.addEventListener('keydown', key, true)
    return () => window.removeEventListener('keydown', key, true)
  }, [keys, onCancel])

  return (
    <div data-menu-lock data-evolution className="fixed inset-0 z-[80] overflow-hidden bg-black">
      <canvas ref={canvas} className="absolute left-0 top-0 max-w-none" style={{ width: view.css(view.cols), height: view.css(view.rows), imageRendering: 'pixelated' }} />
      {box && (
        <div className="absolute inset-x-0 bottom-0" style={{ height: view.css(48) }}>
          {box(view)}
        </div>
      )}
      {keys && (
        <button type="button" className="absolute right-3 top-2 text-sm text-slate-300 [text-shadow:0_0_4px_#000]" onClick={onCancel}>
          {tr('Retour : arrêter', 'Back: stop')}
        </button>
      )}
      {children}
    </div>
  )
}

/** Image (data URL) en points, pour les dessins faits à la main. */
export async function imageOf(src: string): Promise<Img> {
  const el = new Image()
  el.src = src
  await el.decode()
  const c = document.createElement('canvas')
  c.width = el.width
  c.height = el.height
  const g = c.getContext('2d', { willReadFrequently: true })!
  g.drawImage(el, 0, 0)
  return { width: c.width, height: c.height, rgba: new Uint8Array(g.getImageData(0, 0, c.width, c.height).data.buffer) }
}
