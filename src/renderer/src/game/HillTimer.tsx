// Chronomètre de la Butte d'entraînement : petit, en haut à droite, seulement tant que le temps court.
import { useEffect, useState } from 'react'
import { hillClockText } from '@shared/trainerHill'
import { hillTimeNow } from './hillHost'

export function HillTimer({ on }: { on: boolean }): React.JSX.Element | null {
  const [frames, setFrames] = useState<number | null>(null)
  useEffect(() => {
    if (!on) {
      setFrames(null)
      return
    }
    let stop = false
    const tick = (): void => {
      void hillTimeNow().then((t) => {
        if (!stop) setFrames(t.running && t.active ? t.frames : null)
      })
    }
    tick()
    const id = window.setInterval(tick, 250)
    return () => {
      stop = true
      window.clearInterval(id)
    }
  }, [on])
  if (frames === null) return null
  return (
    <div style={{ position: 'absolute', top: 8, right: 8, padding: '2px 8px', background: 'rgba(0,0,0,0.55)', color: '#fff', font: '14px monospace', borderRadius: 4, pointerEvents: 'none', zIndex: 20 }}>
      {hillClockText(frames)}
    </div>
  )
}
