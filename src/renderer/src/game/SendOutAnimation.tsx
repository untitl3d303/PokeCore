import { useEffect, useRef } from 'react'
import { ballSeOf, FPS, sendOutFrame, sendOutMs, type SendOutGeometry } from '@shared/ballAnim'
import { audio } from '../audio'
import { BALL_SPRITE_ROW, type BattleUi } from '@shared/battleUi'

interface Props {
  ui: BattleUi
  ball?: string // type de balle (Ball par défaut)
  geometry: SendOutGeometry
  sceneW: number
  sceneH: number
  onReveal: () => void // la balle s'est ouverte : le monstre apparaît
  onDone: () => void
}

const S = 4 // 4 pixels écran par pixel de la console

function load(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => resolve(null)
    img.src = src
  })
}

// Lancer de la balle d'un dresseur (Red ou l'adversaire) jusqu'à l'ouverture, avec les images de la ROM.
// Si les images manquent, on attend simplement la même durée : le combat n'est jamais bloqué.
export default function SendOutAnimation({ ui, ball = 'pokeball', geometry, sceneW, sceneH, onReveal, onDone }: Props) {
  const ref = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    let alive = true
    let raf = 0
    let revealed = false
    const row = BALL_SPRITE_ROW[ball] ?? 0
    const total = sendOutMs(geometry)
    // sons de la ROM : lancer (54, tâche d envoi de la Ball) puis ouverture (15, particules d'ouverture de la balle)
    const pan = geometry.to.x < sceneW / 2 ? -0.5 : 0.5
    let thrown = false
    let se = ballSeOf(undefined)
    const reveal = (): void => {
      if (!revealed) {
        revealed = true
        void audio.playSe(se.open, pan)
        onReveal()
      }
    }
    void Promise.all([ui.balls ? load(ui.balls) : Promise.resolve(null), ui.particles ? load(ui.particles) : Promise.resolve(null), audio.ballSe()]).then(
      ([balls, particles, ballSe]) => {
        if (!alive) return
        se = ballSe
        const ctx = ref.current?.getContext('2d')
        if (ctx) ctx.imageSmoothingEnabled = false
        const cell = (balls?.width ?? 48) / 3 // case de la planche : 16, ou 32 pour les Balls de Blanc 2
        const start = performance.now()
        const tick = (): void => {
          if (!alive) return
          const ms = performance.now() - start
          const f = sendOutFrame(geometry, ms)
          if (!thrown && (ms * FPS) / 1000 >= (geometry.delayFrames ?? 0)) {
            thrown = true
            void audio.playSe(se.throw, pan)
          }
          if (f.revealed) reveal()
          if (ctx) {
            ctx.clearRect(0, 0, sceneW * S, sceneH * S)
            if (balls && f.ball.visible) {
              ctx.save()
              ctx.translate(f.ball.x * S, f.ball.y * S)
              ctx.rotate((f.ball.rot * Math.PI) / 180)
              ctx.drawImage(balls, (f.ball.open ? 1 : 0) * cell, row * cell, cell, cell, (-cell / 2) * S, (-cell / 2) * S, cell * S, cell * S)
              ctx.restore()
            }
            if (particles) {
              for (const s of f.sparkles) {
                ctx.save()
                ctx.globalAlpha = Math.max(0, s.alpha)
                ctx.translate(s.x * S, s.y * S)
                if (s.flipX) ctx.scale(-1, 1)
                ctx.drawImage(particles, (s.tile % 4) * 8, Math.floor(s.tile / 4) * 8, 8, 8, -4 * S, -4 * S, 8 * S, 8 * S)
                ctx.restore()
              }
            }
          }
          if (f.done || ms > total + 400) {
            reveal()
            onDone()
          } else raf = requestAnimationFrame(tick)
        }
        raf = requestAnimationFrame(tick)
      }
    )
    return () => {
      alive = false
      cancelAnimationFrame(raf)
    }
    // une animation par composant : il est recréé avec une clé pour chaque envoi
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <canvas
      ref={ref}
      width={sceneW * S}
      height={sceneH * S}
      className="pointer-events-none absolute inset-0 h-full w-full"
      style={{ imageRendering: 'pixelated' }}
    />
  )
}
