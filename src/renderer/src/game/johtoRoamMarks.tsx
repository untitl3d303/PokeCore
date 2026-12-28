// Carte de Johto : l'icône de chaque créature errante sur la route où elle se trouve (icônes de la ROM).
import { useEffect, useState } from 'react'

function Mark({ species, left, top, width }: { species: number; left: string; top: string; width: string }) {
  const [src, setSrc] = useState<string | null>(null)
  useEffect(() => {
    let alive = true
    void window.api.getMonIcon(species).then((u) => alive && setSrc(u)).catch(() => {})
    return () => void (alive = false)
  }, [species])
  if (!src) return null
  return <img src={src} alt="" draggable={false} className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2" style={{ left, top, width, imageRendering: 'pixelated' }} />
}

export default function JohtoRoamMarks({ marks }: { marks: { species: number; left: string; top: string; width: string }[] }) {
  return (
    <>
      {marks.map((m) => (
        <Mark key={m.species} {...m} />
      ))}
    </>
  )
}
