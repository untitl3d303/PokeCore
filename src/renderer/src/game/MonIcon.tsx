import { useEffect, useState } from 'react'
import { onRomRegionChange } from './neighbors'

// Icône de menu d'un monstre (numéro national), lue dans la ROM ; gardée en mémoire.
const icons = new Map<number, Promise<string | null>>()
onRomRegionChange(() => icons.clear())
const iconOf = (n: number): Promise<string | null> => {
  let p = icons.get(n)
  if (!p) {
    p = window.api.getMonIcon(n).catch(() => null)
    icons.set(n, p)
  }
  return p
}

export default function MonIcon({ n, className = '' }: { n: number; className?: string }) {
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    let alive = true
    void iconOf(n).then((u) => alive && setUrl(u))
    return () => {
      alive = false
    }
  }, [n])
  return (
    <div
      className={`h-8 w-8 shrink-0 ${className}`}
      style={url ? { backgroundImage: `url(${url})`, backgroundSize: '32px 64px', backgroundPosition: '0 0', imageRendering: 'pixelated' } : undefined}
    />
  )
}
