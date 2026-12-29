// Repli à nous quand la séquence d'attaque de la ROM manque : un éclat discret de la couleur du type, dessiné
// par-dessus l'image (boule qui va vers la cible, puis impact). Aussi les éclairs d'entrée et de transformation.
import type { ScreenPoint } from '../types'

const run = (element: HTMLElement, frames: Keyframe[], ms: number): Promise<void> => {
  const animation = element.animate(frames, { duration: ms, easing: 'ease-out', fill: 'forwards' })
  return animation.finished.then(
    () => element.remove(),
    () => element.remove()
  )
}

function dot(layer: HTMLElement, at: ScreenPoint, size: number, background: string): HTMLElement {
  const el = document.createElement('div')
  el.style.cssText = `position:absolute;left:${at.x}px;top:${at.y}px;width:${size}px;height:${size}px;margin:${-size / 2}px 0 0 ${-size / 2}px;border-radius:50%;background:${background};pointer-events:none;mix-blend-mode:screen`
  layer.appendChild(el)
  return el
}

const glow = (color: string): string => `radial-gradient(circle, #fff 0%, ${color} 35%, transparent 70%)`

export function burst(layer: HTMLElement, at: ScreenPoint, color: string, size: number, ms: number): Promise<void> {
  return run(dot(layer, at, size, glow(color)), [{ transform: 'scale(0.2)', opacity: 1 }, { transform: 'scale(1)', opacity: 0.9, offset: 0.5 }, { transform: 'scale(1.4)', opacity: 0 }], ms)
}

export function ball(layer: HTMLElement, from: ScreenPoint, to: ScreenPoint, color: string, size: number, ms: number): Promise<void> {
  const move = `translate(${to.x - from.x}px, ${to.y - from.y}px)`
  return run(dot(layer, from, size, glow(color)), [{ transform: 'translate(0,0) scale(0.5)', opacity: 0.2 }, { opacity: 1, offset: 0.2 }, { transform: `${move} scale(1.1)`, opacity: 1 }], ms)
}

/** voile blanc qui monte puis retombe ; `peak` est appelé au plus fort */
export async function flash(layer: HTMLElement, at: ScreenPoint, size: number, ms: number, peak?: () => void): Promise<void> {
  const el = dot(layer, at, size, 'radial-gradient(circle, #fff 0%, #fff 40%, rgba(186,230,253,0.6) 55%, transparent 70%)')
  const up = el.animate([{ transform: 'scale(0.1)', opacity: 0 }, { transform: 'scale(1)', opacity: 1 }], { duration: ms * 0.45, easing: 'ease-in', fill: 'forwards' })
  await up.finished.catch(() => {})
  peak?.()
  await run(el, [{ transform: 'scale(1)', opacity: 1 }, { transform: 'scale(1.5)', opacity: 0 }], ms * 0.55)
}

export function clearFx(layer: HTMLElement): void {
  for (const a of layer.getAnimations({ subtree: true })) a.cancel()
  layer.replaceChildren()
}
