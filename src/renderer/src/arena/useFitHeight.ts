// L'écran d'Arène tient toujours dans la fenêtre, sans défilement : les cases et l'anneau rétrécissent (arena.css),
// et si ça ne suffit pas (petite fenêtre, tournoi) tout est réduit petit à petit jusqu'à rentrer.
import { useLayoutEffect, useRef, type RefObject } from 'react'

const MIN = 0.5 // en dessous, illisible : la barre de défilement revient
const STEP = 0.03

function fit(box: HTMLElement, el: HTMLElement): void {
  let z = 1
  el.style.setProperty('zoom', '1')
  while (z > MIN && (el.scrollHeight > el.clientHeight + 1 || box.scrollHeight > box.clientHeight + 1)) {
    z = Math.max(MIN, z - STEP)
    el.style.setProperty('zoom', String(z))
  }
}

export function useFitHeight(): { box: RefObject<HTMLDivElement | null>; inner: RefObject<HTMLDivElement | null> } {
  const box = useRef<HTMLDivElement>(null)
  const inner = useRef<HTMLDivElement>(null)
  // à chaque affichage : le contenu a pu changer (format, amis, message)
  useLayoutEffect(() => {
    if (box.current && inner.current) fit(box.current, inner.current)
  })
  useLayoutEffect(() => {
    const b = box.current
    if (!b) return
    const o = new ResizeObserver(() => inner.current && fit(b, inner.current))
    o.observe(b)
    return () => o.disconnect()
  }, [])
  return { box, inner }
}
