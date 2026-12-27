// L'annonce d'un lieu de Blanc 2 : le nom descend d'en haut, la saison monte d'en bas, puis les deux s'en vont.
import { useEffect, useMemo, useState } from 'react'
import { blit, canvas, write } from '@shared/dsImg'
import { unysPlaceAt, type UnysPlace } from '@shared/unysPlace'
import { useUnysKit } from './unysKit'
import { toUrl } from './unysView'

/** Image par image, à 30 par seconde. */
function useFrame(key: string): number {
  const [frame, setFrame] = useState(0)
  useEffect(() => {
    const start = performance.now()
    let id = requestAnimationFrame(function step(now) {
      setFrame(Math.max(0, Math.floor((now - start) * 0.03)))
      id = requestAnimationFrame(step)
    })
    return () => cancelAnimationFrame(id)
  }, [key])
  return frame
}

/** `place` absent : la bande du haut seule, sans signe. */
export function UnysBanner({ text, place }: { text: string; place?: UnysPlace }) {
  const kit = useUnysKit()
  const at = unysPlaceAt(useFrame(text))
  const art = kit?.art.place
  const images = useMemo(() => {
    if (!kit || !art) return null
    const top = canvas(256, 40)
    blit(top, art.top, 0, 0)
    const icon = place && art.icons[place.icon]
    if (icon) blit(top, icon, 0, 0)
    write(top, kit.font, text, 30, 3, art.ink)
    const bottom = canvas(256, 32)
    blit(bottom, art.bottom, 0, 0)
    const season = place && art.seasons[place.season]
    if (season) blit(bottom, season, 194, 12)
    return { top: toUrl(top), bottom: toUrl(bottom) }
  }, [kit, art, text, place])
  if (!images || !at) return null
  const layer = (src: string, height: number, shift: number, side: 'top' | 'bottom', alt: string): React.ReactElement => (
    <div className="absolute inset-x-0 mx-auto overflow-hidden" style={{ [side]: 0, width: 'min(100cqw, 768px)', aspectRatio: `256 / ${height}` }}>
      <img alt={alt} src={src} className="w-full" style={{ imageRendering: 'pixelated', transform: `translateY(${(100 * shift) / height}%)` }} />
    </div>
  )
  return (
    <div className="pointer-events-none absolute inset-0 z-20" style={{ containerType: 'inline-size' }}>
      {layer(images.top, 40, at.top, 'top', text)}
      {place && layer(images.bottom, 32, at.bottom, 'bottom', '')}
    </div>
  )
}

/** L'annonce d'un lieu : celle de Blanc 2, sinon ce qu'on affichait. */
export function UnysArrival({ name, place, children }: { name: string; place?: UnysPlace; children: React.ReactElement }) {
  return useUnysKit() ? <UnysBanner text={name} place={place} /> : children
}
