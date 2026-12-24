// Fenêtre DS (sceaux, Poffins) : toile 256x192 (ou deux écrans côte à côte) par-dessus la carte, curseur, souris et clavier.
import { tr } from '@shared/lang/tr'
import { isBackKey, isPaused, setControlsPaused } from './controls'
import { isConfirmKey, menuDirection } from './menuNav'
import type MapScene from './MapScene'
import { sealPen, type Pen, type Spot } from './sinnohSealsDraw'

export interface View {
  spots: () => Spot[]
  paint: (pen: Pen) => void
  act: (id: string, point: { x: number; y: number } | null) => void | Promise<void>
  back: () => void | Promise<void>
  help?: string // ligne d'aide propre à cette vue ('' : aucune)
  arrows?: (dir: NonNullable<ReturnType<typeof menuDirection>>) => boolean
  move?: (x: number, y: number) => void
  drop?: (id: string) => void // clic droit
  click?: (x: number, y: number) => boolean // clic libre (sceau tenu)
  pointer?: (x: number, y: number, down: boolean, at: number) => void // glisser, bouton tenu (la marmite)
  hold?: (code: number, down: boolean, at: number) => boolean // touche tenue ; vrai : la vue la garde
}

export type SealFont = Parameters<typeof sealPen>[1]

export const dsFont = async (): Promise<SealFont> => (await window.api.getDsUi?.())?.fonts.system ?? null

/** La fenêtre : toile, curseur, souris et clavier. `run` se termine quand `close` est appelé. */
export async function screen(scene: MapScene, make: (close: () => void, go: (v: View) => void, redraw: () => void) => View, font: SealFont, { width = 256, help = '' }: { width?: number; help?: string } = {}): Promise<void> {
  const host = scene.game.canvas?.parentElement
  if (!host) return
  if (getComputedStyle(host).position === 'static') host.style.position = 'relative'
  const box = document.createElement('div')
  box.style.cssText = 'position:absolute;inset:0;z-index:40;background:rgba(0,0,0,.92);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;container-type:size;user-select:none'
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = 192
  canvas.style.cssText = `width:min(100cqw - 24px, (100cqh - 56px) * ${width / 192});image-rendering:pixelated;cursor:pointer`
  const hint = document.createElement('div')
  hint.style.cssText = 'color:#bbb;font:clamp(12px, 1cqw, 16px) monospace;text-align:center'
  const usual = help || tr('Souris : cliquer ; clic droit range un sceau. Clavier : flèches, A valider, Retour.', 'Mouse: click; right click removes a seal. Keys: arrows, A, Back.')
  hint.textContent = usual
  box.append(canvas, hint)
  host.appendChild(box)
  const g = canvas.getContext('2d')!
  g.imageSmoothingEnabled = false
  const pen = sealPen(g, font)
  const wasPaused = isPaused()
  setControlsPaused(true)

  let cursor = 0
  let keys = false // le cadre du curseur ne se montre qu'au clavier
  let busy = false
  let done: () => void = () => {}
  const finished = new Promise<void>((r) => (done = r))
  let view: View
  const paint = (): void => {
    g.clearRect(0, 0, width, 192)
    hint.textContent = view.help ?? usual
    view.paint(pen)
    const s = view.spots()[cursor]
    if (keys && s) pen.frame(s)
  }
  const go = (v: View): void => {
    view = v
    cursor = 0
  }
  view = make(() => done(), go, () => paint())
  const run = async (work: () => void | Promise<void>): Promise<void> => {
    if (busy) return
    busy = true
    try {
      await work()
    } finally {
      busy = false
      cursor = Math.min(cursor, Math.max(0, view.spots().length - 1))
      paint()
    }
  }
  const at = (e: MouseEvent): { x: number; y: number } => {
    const r = canvas.getBoundingClientRect()
    return { x: ((e.clientX - r.left) * width) / r.width, y: ((e.clientY - r.top) * 192) / r.height }
  }
  // le dernier dessiné est au-dessus : on cherche à rebours
  const under = (p: { x: number; y: number }): Spot | undefined => [...view.spots()].reverse().find((s) => p.x >= s.x && p.x < s.x + s.w && p.y >= s.y && p.y < s.y + s.h)
  canvas.addEventListener('mousemove', (e) => {
    const p = at(e)
    view.move?.(p.x, p.y)
    paint()
  })
  canvas.addEventListener('click', (e) => {
    keys = false
    const p = at(e)
    void run(async () => {
      if (view.click?.(p.x, p.y)) return
      const s = under(p)
      if (s) await view.act(s.id, p)
    })
  })
  canvas.addEventListener('contextmenu', (e) => {
    e.preventDefault()
    const s = under(at(e))
    void run(() => (s ? view.drop?.(s.id) : undefined))
  })
  // glisser : suivi même hors de la toile, lâché au relâchement du bouton
  let pressed = false
  const onPointer = (e: MouseEvent): void => {
    if (e.type === 'mousedown') pressed = e.button === 0
    else if (e.type === 'mouseup') pressed = false
    const p = at(e)
    view.pointer?.(p.x, p.y, pressed, e.timeStamp)
  }
  canvas.addEventListener('mousedown', onPointer)
  window.addEventListener('mousemove', onPointer)
  window.addEventListener('mouseup', onPointer)
  const onUp = (e: KeyboardEvent): void => void view.hold?.(e.keyCode, false, e.timeStamp)
  window.addEventListener('keyup', onUp, true)
  const onKey = (e: KeyboardEvent): void => {
    e.preventDefault()
    e.stopImmediatePropagation()
    if (view.hold?.(e.keyCode, true, e.timeStamp)) return
    const dir = menuDirection(e.keyCode)
    if (!dir && e.repeat) return
    void run(async () => {
      keys = true
      if (dir) {
        if (view.arrows?.(dir)) return
        const n = view.spots().length
        cursor = (cursor + (dir === 'right' || dir === 'down' ? 1 : n - 1)) % Math.max(1, n)
      } else if (isConfirmKey(e.keyCode)) {
        const s = view.spots()[cursor]
        if (!view.click?.(NaN, NaN) && s) await view.act(s.id, null)
      } else if (isBackKey(e)) await view.back()
    })
  }
  window.addEventListener('keydown', onKey, true)
  const leave = (): void => done()
  scene.events.once('shutdown', leave)
  scene.events.once('destroy', leave)
  paint()
  try {
    await finished
  } finally {
    scene.events.off('shutdown', leave)
    scene.events.off('destroy', leave)
    window.removeEventListener('keydown', onKey, true)
    window.removeEventListener('keyup', onUp, true)
    window.removeEventListener('mousemove', onPointer)
    window.removeEventListener('mouseup', onPointer)
    box.remove()
    setControlsPaused(wasPaused)
  }
}
