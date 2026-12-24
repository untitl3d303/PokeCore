import { useEffect, useState } from 'react'
import { onRomRegionChange } from './neighbors'

// Icône de menu d'un monstre (numéro national), lue dans la ROM ; gardée en mémoire.
const icons = new Map<string, Promise<string | null>>()
onRomRegionChange(() => icons.clear())
const iconOf = (n: number, form: number): Promise<string | null> => {
  const key = `${n}-${form}`
  let p = icons.get(key)
  if (!p) {
    p = window.api.getMonIcon(n, form).catch(() => null)
    icons.set(key, p)
  }
  return p
}

export default function MonIcon({ n, form = 0, className = '' }: { n: number; form?: number; className?: string }) {
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    let alive = true
    void iconOf(n, form).then((u) => alive && setUrl(u))
    return () => {
      alive = false
    }
  }, [n, form])
  return (
    <div
      className={`h-8 w-8 shrink-0 ${className}`}
      style={url ? { backgroundImage: `url(${url})`, backgroundSize: '32px 64px', backgroundPosition: '0 0', imageRendering: 'pixelated' } : undefined}
    />
  )
}
