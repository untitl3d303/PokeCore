import { useEffect, useState } from 'react'
import { onRomRegionChange } from './neighbors'

// Icône d'un objet (lue dans la ROM, mise en cache ici). Sans ROM ou sans icône : un carré vide, le menu reste utilisable.
const cache = new Map<number, Promise<string | null>>()
onRomRegionChange(() => cache.clear())

function loadIcon(n: number): Promise<string | null> {
  let p = cache.get(n)
  if (!p) {
    p = window.api.getItemIcon(n).catch(() => null)
    cache.set(n, p)
  }
  return p
}

interface Props {
  n: number // numéro d'objet de la ROM (0 = pas d'icône)
  size?: number // côté affiché en pixels (l'image fait 24x24, on l'agrandit par multiples)
}

export default function ItemIcon({ n, size = 24 }: Props) {
  const [src, setSrc] = useState<string | null>(null)
  useEffect(() => {
    let alive = true
    setSrc(null)
    if (n > 0) void loadIcon(n).then((s) => alive && setSrc(s))
    return () => {
      alive = false
    }
  }, [n])
  return src ? (
    <img src={src} width={size} height={size} alt="" draggable={false} style={{ imageRendering: 'pixelated' }} />
  ) : (
    <span style={{ width: size, height: size }} className="inline-block shrink-0" />
  )
}
