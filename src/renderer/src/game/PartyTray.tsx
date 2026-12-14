import { useEffect, useRef, useState } from 'react'
import { trayAt } from '@shared/battleIntro'
import type { TrayBall } from '@shared/battle'
import { audio } from '../audio'

// Résumé d'équipe des combats de dresseurs (images de la ROM) : une barre et 6 balles (normale, vide, statut, K.O.)
// qui glissent depuis le bord, une par une, avec le son de la ROM. Positions du jeu (écran de combat 240 px de large) :
// joueur : barre à (136, 96) vers la droite, balle i centrée en (160 + 10i, 92) ;
// adversaire : barre retournée finissant en x = 104, y = 40, balle i centrée en (80 - 10i, 36).
const FRAME: Record<TrayBall, number> = { ok: 0, empty: 1, status: 2, fainted: 3 }

interface Props {
  side: 'player' | 'foe'
  balls: TrayBall[]
  tray: string // 128x8
  trayBalls: string // 32x8
  leaving: boolean // le dresseur envoie son monstre : le résumé s'efface
  sceneW: number
  sceneH: number
}

export default function PartyTray({ side, balls, tray, trayBalls, leaving, sceneW, sceneH }: Props) {
  const foe = side === 'foe'
  const [f, setF] = useState(0)
  const sounded = useRef(new Set<number>())
  useEffect(() => {
    const start = performance.now()
    let tray = { enter: 107, ball: 108, empty: 109 }
    void audio.traySe().then((t) => {
      tray = t
      if (side === 'player') void audio.playSe(t.enter) // la barre arrive (un seul son pour les deux résumés)
    })
    let raf = 0
    const step = (now: number): void => {
      const t = ((now - start) * 60) / 1000
      setF(t)
      const pose = trayAt(t, foe)
      pose.balls.forEach((off, i) => {
        if (off > 0 || sounded.current.has(i)) return
        sounded.current.add(i)
        void audio.playSe(balls[i] === 'empty' ? tray.empty : tray.ball, foe ? -0.5 : 0.5)
      })
      if (sounded.current.size < 6) raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
    // une seule entrée par combat
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const pose = trayAt(f, foe)
  const dir = foe ? -1 : 1 // vers l'extérieur
  const pct = (v: number, of: number): string => `${(v / of) * 100}%`
  const barLeft = foe ? 104 - 128 : 136
  const barTop = foe ? 40 : 96
  return (
    <div className="pointer-events-none absolute inset-0" style={{ opacity: leaving ? 0 : 1, transition: 'opacity 270ms linear' }}>
      <img
        src={tray}
        alt=""
        className="absolute"
        style={{
          left: pct(barLeft + dir * pose.bar, sceneW),
          top: pct(barTop, sceneH),
          width: pct(128, sceneW),
          transform: foe ? 'scaleX(-1)' : undefined,
          imageRendering: 'pixelated'
        }}
      />
      {balls.map((b, i) => {
        const cx = foe ? 80 - 10 * i : 160 + 10 * i
        const cy = foe ? 36 : 92
        return (
          <div
            key={i}
            className="absolute"
            style={{
              left: pct(cx - 4 + dir * pose.balls[i], sceneW),
              top: pct(cy - 4, sceneH),
              width: pct(8, sceneW),
              aspectRatio: '1 / 1',
              backgroundImage: `url(${trayBalls})`,
              backgroundSize: '400% 100%',
              backgroundPosition: `${(FRAME[b] / 3) * 100}% 0`,
              imageRendering: 'pixelated'
            }}
          />
        )
      })}
    </div>
  )
}
