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
  scale?: number // sinon : agrandissement de l'image selon sa propre taille (24x24 GBA, 32x32 DS)
}

export default function ItemIcon({ n, size = 24, scale }: Props) {
  const [src, setSrc] = useState<string | null>(null)
  const [own, setOwn] = useState(0) // côté de l'image, une fois chargée
  useEffect(() => {
    let alive = true
    setSrc(null)
    if (n > 0) void loadIcon(n).then((s) => alive && setSrc(s))
    return () => {
      alive = false
    }
  }, [n])
  return src ? (
    <img src={src} width={scale && own ? own * scale : size} height={scale && own ? own * scale : size} onLoad={scale ? (e) => setOwn(e.currentTarget.naturalWidth) : undefined} alt="" draggable={false} style={{ imageRendering: 'pixelated' }} />
  ) : (
    <span style={{ width: size, height: size }} className="inline-block shrink-0" />
  )
}
