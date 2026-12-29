import { useEffect, useRef, useState } from 'react'
import { trayAt, type TrayPose } from '@shared/battleIntro'
import { useBandSkins } from './framePack'
import { useDsSkin } from './dsSkin'
import DsTray from './DsTray'
import { useUnysKit } from './unysKit'
import { UnysTray } from './unysBattleView'
import type { TrayBall } from '@shared/battle'
import { audio } from '../audio'
import { usePixelBox } from './usePixelBox'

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

// Glissade d'entrée des deux résumés (et ses sons) : où en sont la barre et chaque balle.
export function useTrayPose(side: 'player' | 'foe', balls: TrayBall[]): TrayPose {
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
  return trayAt(f, foe)
}

export default function PartyTray(p: Props) {
  const { ds, unys } = useBandSkins(useDsSkin(), useUnysKit()) // combat de Blanc 2, ou cadres choisis
  if (unys) return <UnysTray kit={unys} side={p.side} balls={p.balls} leaving={p.leaving} />
  if (ds) return <DsTray skin={ds} side={p.side} balls={p.balls} leaving={p.leaving} />
  return <RomTray {...p} />
}

function RomTray({ side, balls, tray, trayBalls, leaving, sceneW, sceneH }: Props) {
  const foe = side === 'foe'
  const [area, setArea] = useState<HTMLDivElement | null>(null)
  const box = usePixelBox(area, (r, dpr) => ({ k: Math.max(1, Math.round((r.width * dpr) / sceneW)), x: 0, y: 0 }), String(sceneW))
  const pose = useTrayPose(side, balls)
  const dir = foe ? -1 : 1 // vers l'extérieur
  // pixels tous égaux : taille entière, coins calés sur les points de l'écran
  const pct = (v: number, of: number): string => (box ? `${Math.round((v * box.width * box.dpr) / sceneW) / box.dpr}px` : `${(v / of) * 100}%`)
  const size = (n: number): string => (box ? `${(n * box.k) / box.dpr}px` : `${(n / sceneW) * 100}%`)
  const barLeft = foe ? 104 - 128 : 136
  const barTop = foe ? 40 : 96
  return (
    <div ref={setArea} className="pointer-events-none absolute inset-0" style={{ opacity: leaving ? 0 : 1, transition: 'opacity 270ms linear' }}>
      <img
        src={tray}
        alt=""
        className="absolute"
        style={{
          left: pct(barLeft + dir * pose.bar, sceneW),
          top: pct(barTop, sceneH),
          width: size(128),
          maxWidth: 'none',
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
              width: size(8),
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
