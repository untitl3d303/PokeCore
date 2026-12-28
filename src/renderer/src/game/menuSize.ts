// Taille des 5 menus à onglets (Équipe, Sac, Dresseur, Dex, Carte) : deux tiers de la fenêtre de jeu, en 16:9.
// Fenêtre étroite (moitié d'écran du mode 2J scindé) : ils s'étalent, et leur contenu est réduit pour garder sa mise en page.
import { useLayoutEffect, useState, type RefObject } from 'react'

export interface MenuSize {
  w: number
  h: number
  zoom: number
}

export const BAND_H = 40 // hauteur des onglets posés au-dessus de la fenêtre (menuTabs.css)
const ENOUGH = 840 // largeur à partir de laquelle la mise en page tient sans rien réduire
const FULL_W = 1100
const FULL_H = 620
const MIN_ZOOM = 0.6 // en dessous : illisible

export function menuSize(cw: number, ch: number): MenuSize {
  const w = Math.min(cw * 0.76, ch * 1.18)
  if (w >= ENOUGH) return { w, h: (w * 9) / 16, zoom: 1 }
  const wide = Math.min(cw * 0.96, ch * 1.9)
  const h = Math.max(120, Math.min(ch * 0.96 - 2 * BAND_H, wide * 0.72))
  return { w: wide, h, zoom: Math.min(1, Math.max(MIN_ZOOM, Math.min(wide / FULL_W, h / FULL_H))) }
}

export function useMenuSize(box: RefObject<HTMLElement | null>): MenuSize | null {
  const [size, setSize] = useState<MenuSize | null>(null)
  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    const measure = (): void => setSize(menuSize(el.clientWidth, el.clientHeight))
    measure()
    const o = new ResizeObserver(measure)
    o.observe(el)
    return () => o.disconnect()
  }, [box])
  return size
}
