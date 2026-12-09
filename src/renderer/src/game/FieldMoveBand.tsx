import { useEffect, useRef, useState } from 'react'
import { BAND_CRY_AT, bandAt } from '@shared/fieldFx'

// Bandeau « montrer le monstre » des CS (effet de terrain 6 de la ROM) : bande de traînées (images de la ROM) qui s'ouvre
// au milieu de l'écran, le monstre arrive de la droite, crie, repart à gauche, puis la bande se referme.
// Échelle : la bande fait 80 px sur un écran de 160 px, donc la moitié de la hauteur de la vue.
const HOLD = 60 // images où le monstre reste au centre (le temps du cri)

interface Props {
  band: string | null // PNG 256x80 (noir dehors, bleu à l'intérieur)
  mon: string | null // image de face du monstre (64x64)
  onCry: () => void
  onDone: () => void
}

export default function FieldMoveBand({ band, mon, onCry, onDone }: Props) {
  const box = useRef<HTMLDivElement>(null)
  const [h, setH] = useState(0)
  const [t, setT] = useState(0)
  const cb = useRef({ onCry, onDone })
  cb.current = { onCry, onDone }
  useEffect(() => {
    const el = box.current
    if (!el) return
    const ro = new ResizeObserver(() => setH(el.clientHeight))
    ro.observe(el)
    setH(el.clientHeight)
    return () => ro.disconnect()
  }, [])
  useEffect(() => {
    const start = performance.now()
    let cried = false
    let raf = 0
    const step = (now: number): void => {
      const f = ((now - start) * 60) / 1000
      setT(f)
      if (!cried && f >= BAND_CRY_AT) {
        cried = true
        cb.current.onCry()
      }
      if (bandAt(f, HOLD).done) {
        cb.current.onDone()
        return
      }
      raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [])
  const st = bandAt(t, HOLD)
  const s = h / 160 // pixels de la vue par pixel de la console
  return (
    <div ref={box} className="pointer-events-none absolute inset-0 z-20 overflow-hidden">
      {s > 0 && st.half > 0 && (
        <div
          className="absolute inset-x-0"
          style={{
            top: `calc(50% - ${st.half * s}px)`,
            height: st.half * 2 * s,
            backgroundColor: band ? undefined : '#000',
            backgroundImage: band ? `url(${band})` : undefined,
            backgroundRepeat: 'repeat-x',
            backgroundSize: `${256 * s}px ${80 * s}px`,
            backgroundPosition: `${-((st.scroll * s) % (256 * s))}px center`,
            imageRendering: 'pixelated'
          }}
        />
      )}
      {s > 0 && mon && st.monX !== null && (
        <img
          src={mon}
          alt=""
          className="absolute"
          style={{
            width: 64 * s,
            height: 64 * s,
            left: `calc(50% + ${(st.monX - 120 - 32) * s}px)`,
            top: `calc(50% - ${32 * s}px)`,
            imageRendering: 'pixelated'
          }}
        />
      )}
    </div>
  )
}
