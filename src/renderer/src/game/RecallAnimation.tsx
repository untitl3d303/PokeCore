import { useEffect, useRef } from 'react'
import { recallFrame, recallMs, type RecallGeometry } from '@shared/ballAnim'
import { BALL_SPRITE_ROW, type BattleUi } from '@shared/battleUi'

interface Props {
  ui: BattleUi
  ball?: string
  geometry: RecallGeometry
  sceneW: number
  sceneH: number
  // état du sprite du monstre rappelé à chaque image (null = animation finie : le sprite redevient normal)
  onMon: (m: { scale: number; white: number } | null) => void
  onDone: () => void
}

const S = 4

function load(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => resolve(null)
    img.src = src
  })
}

// Retour dans la balle : rayon rouge, monstre blanc qui rétrécit. Sans images, on attend la même durée.
export default function RecallAnimation({ ui, ball = 'pokeball', geometry, sceneW, sceneH, onMon, onDone }: Props) {
  const ref = useRef<HTMLCanvasElement>(null)
  const monRef = useRef(onMon)
  monRef.current = onMon

  useEffect(() => {
    let alive = true
    let raf = 0
    const row = BALL_SPRITE_ROW[ball] ?? 0
    const total = recallMs(geometry)
    void Promise.all([ui.balls ? load(ui.balls) : Promise.resolve(null), ui.particles ? load(ui.particles) : Promise.resolve(null)]).then(
      ([balls, particles]) => {
        if (!alive) return
        const ctx = ref.current?.getContext('2d')
        if (ctx) ctx.imageSmoothingEnabled = false
        const cell = (balls?.width ?? 48) / 3 // case de la planche : 16, ou 32 pour les Balls de Blanc 2
        const start = performance.now()
        const tick = (): void => {
          if (!alive) return
          const ms = performance.now() - start
          const f = recallFrame(geometry, ms)
          monRef.current(f.mon.visible ? { scale: Math.max(0.01, f.mon.scale), white: f.mon.white } : { scale: 0.01, white: 1 })
          if (ctx) {
            ctx.clearRect(0, 0, sceneW * S, sceneH * S)
            if (f.beam.visible) {
              ctx.lineCap = 'round'
              ctx.strokeStyle = 'rgba(240, 40, 40, 0.55)'
              ctx.lineWidth = 6 * S
              ctx.beginPath()
              ctx.moveTo(f.beam.x1 * S, f.beam.y1 * S)
              ctx.lineTo(f.beam.x2 * S, f.beam.y2 * S)
              ctx.stroke()
              ctx.strokeStyle = '#ff9090'
              ctx.lineWidth = 2 * S
              ctx.stroke()
            }
            if (balls && f.ball.visible) {
              ctx.drawImage(balls, (f.ball.open ? 1 : 0) * cell, row * cell, cell, cell, (f.ball.x - cell / 2) * S, (f.ball.y - cell / 2) * S, cell * S, cell * S)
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
            monRef.current(null)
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
    // une animation par composant (recréé avec une clé)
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
