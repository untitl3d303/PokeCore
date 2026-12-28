// Icônes 3D du menu : une bande de 24 images par objet (assets/menu, dessinées par scripts/menuIcons3d.mjs).
import { useEffect, useRef } from 'react'
import team from '../assets/menu/team.png'
import bag from '../assets/menu/bag.png'
import card from '../assets/menu/card.png'
import dex from '../assets/menu/dex.png'
import map from '../assets/menu/map.png'

const SHEETS = { team, bag, card, dex, map }
export type MenuIconName = keyof typeof SHEETS

const LAST = 23 // dernière image : objet ouvert ou allumé
const FRAME_MS = 30

/** `on` : joue l'animation jusqu'au bout ; à false, elle repart en arrière d'où elle en est. */
export default function MenuIcon({ name, on }: { name: MenuIconName; on: boolean }) {
  const el = useRef<HTMLSpanElement>(null)
  const frame = useRef(0)
  useEffect(() => {
    const goal = on ? LAST : 0
    const show = (f: number): void => {
      frame.current = f
      if (el.current) el.current.style.backgroundPositionX = `${(f / LAST) * 100}%`
    }
    if (frame.current === goal) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return show(goal)
    const id = window.setInterval(() => {
      show(frame.current + Math.sign(goal - frame.current))
      if (frame.current === goal) window.clearInterval(id)
    }, FRAME_MS)
    return () => window.clearInterval(id)
  }, [on])
  return <span ref={el} aria-hidden className="menu-ico" style={{ backgroundImage: `url(${SHEETS[name]})` }} />
}
