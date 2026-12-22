import { useLayoutEffect, useState } from 'react'

// Place d'un cadre de la ROM en pixels tous égaux : k = points de l'écran par pixel de console (entier),
// x / y = petit décalage qui cale le coin du cadre sur les points de l'écran (pixels CSS).
export interface PixelBox {
  k: number
  dpr: number
  x: number
  y: number
  width: number // zone mesurée (pixels CSS)
  height: number
}

// fit : calcule la place à partir de la zone mesurée ; refait quand la zone, la fenêtre ou le zoom de Windows change.
export function usePixelBox(el: HTMLElement | null, fit: (r: DOMRect, dpr: number) => Omit<PixelBox, 'dpr' | 'width' | 'height'>, key: string): PixelBox | null {
  const [box, setBox] = useState<PixelBox | null>(null)
  useLayoutEffect(() => {
    if (!el) return
    const measure = (): void => {
      const r = el.getBoundingClientRect()
      const dpr = window.devicePixelRatio || 1
      if (!r.width) return
      const b = { ...fit(r, dpr), dpr, width: r.width, height: r.height }
      setBox((old) => (old && Object.entries(b).every(([k, v]) => old[k as keyof PixelBox] === v) ? old : b))
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    window.addEventListener('resize', measure)
    return () => {
      ro.disconnect()
      window.removeEventListener('resize', measure)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [el, key])
  return box
}
