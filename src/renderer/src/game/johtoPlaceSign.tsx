import { useEffect, useState, type ReactNode } from 'react'
import { getPlayRegion } from './neighbors'

interface Props {
  group: number
  index: number
  name: string
  /** Cadre des autres régions, gardé aussi quand la zone n'a pas de panneau. */
  children: ReactNode
}

/** Panneau d'entrée de zone des ROM DS (Platine, HeartGold), à la taille d'un écran DS agrandi. */
export default function JohtoPlaceSign({ group, index, name, children }: Props) {
  const region = getPlayRegion()
  const ds = region === 'johto' || region === 'sinnoh'
  const [src, setSrc] = useState<string | null | undefined>(undefined) // undefined : lecture en cours
  useEffect(() => {
    let alive = true
    if (ds) void window.api.getJohtoPlaceSign(group, index, name).then((s) => alive && setSrc(s)).catch(() => alive && setSrc(null))
    return () => {
      alive = false
    }
  }, [ds, group, index, name])
  if (!ds || src === null) return <>{children}</>
  if (!src) return null
  return <img src={src} alt={name} draggable={false} className="place-popup pointer-events-none absolute left-3 top-12 z-20 w-[408px]" style={{ imageRendering: 'pixelated' }} />
}
