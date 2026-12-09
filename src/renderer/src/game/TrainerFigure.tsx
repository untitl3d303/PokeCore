import { useEffect, useRef, type CSSProperties } from 'react'
import { figureFrame, figureMs, type FigureKind } from '@shared/trainerFigure'

interface Props {
  kind: FigureKind
  image: string // image du dresseur (Red : planche de 5 cadres 64x64 ; adversaire : une image)
  place: CSSProperties // position de base (voir spriteStyle de l'écran de combat)
  onThrow: () => void // la balle part
  onDone: () => void
}

// Le dresseur qui réapparaît pour envoyer un monstre : glisse jusqu'à sa plateforme, lance, ressort.
export default function TrainerFigure({ kind, image, place, onThrow, onDone }: Props) {
  const ref = useRef<HTMLDivElement>(null)
  const cb = useRef({ onThrow, onDone })
  cb.current = { onThrow, onDone }
  useEffect(() => {
    let alive = true
    let raf = 0
    let thrown = false
    const start = performance.now()
    const tick = (): void => {
      if (!alive) return
      const ms = performance.now() - start
      const f = figureFrame(kind, ms)
      const el = ref.current
      if (el) {
        el.style.transform = `translateX(${f.dx * 100}%)`
        if (kind === 'player') el.style.backgroundPosition = `${f.frame * 25}% 0`
        el.style.visibility = f.visible ? 'visible' : 'hidden'
      }
      if (f.throwNow && !thrown) {
        thrown = true
        cb.current.onThrow()
      }
      if (f.done || ms > figureMs(kind) + 400) {
        if (!thrown) cb.current.onThrow()
        cb.current.onDone()
      } else raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => {
      alive = false
      cancelAnimationFrame(raf)
    }
    // une apparition par composant (recréé avec une clé)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const start = figureFrame(kind, 0)
  return kind === 'player' ? (
    <div
      ref={ref}
      className="absolute"
      style={{
        ...place,
        aspectRatio: '1 / 1',
        backgroundImage: `url(${image})`,
        backgroundSize: '500% 100%',
        backgroundPosition: '0% 0',
        transform: `translateX(${start.dx * 100}%)`
      }}
    />
  ) : (
    <div ref={ref} className="absolute" style={{ ...place, transform: `translateX(${start.dx * 100}%)` }}>
      <img src={image} alt="" style={{ width: '100%', imageRendering: 'pixelated' }} />
    </div>
  )
}
