import { useEffect, useRef } from 'react'
import { ballFrame, captureSounds, FPS, totalMs, type BallGeometry } from '@shared/ballAnim'
import { audio } from '../audio'
import { BALL_SPRITE_ROW, type BattleUi } from '@shared/battleUi'

interface Props {
  ball: string
  shakes: number
  caught: boolean
  ui: BattleUi
  foeSrc: string | null
  foeSize?: number // côté de cette image dans la scène
  geometry: BallGeometry
  sceneW: number
  sceneH: number
  onDone: () => void
  onMon?: (scale: number) => void // combat 3D : taille du monstre sauvage, qui n'est pas dessiné ici
}

const S = 4 // résolution de dessin : 4 pixels écran par pixel de la console

function load(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = reject
    img.src = src
  })
}

// Dessine l'animation de capture par-dessus le décor : balle, étincelles et monstre sauvage qui rétrécit.
export default function CaptureAnimation({ ball, shakes, caught, ui, foeSrc, foeSize = 64, geometry, sceneW, sceneH, onDone, onMon }: Props) {
  const ref = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    let alive = true
    let raf = 0
    const row = BALL_SPRITE_ROW[ball] ?? 0
    const params = { shakes, caught }
    let sounds: ReturnType<typeof captureSounds> = []
    let nextSound = 0
    void Promise.all([
      ui.balls ? load(ui.balls) : Promise.resolve(null),
      ui.particles ? load(ui.particles) : Promise.resolve(null),
      foeSrc ? load(foeSrc) : Promise.resolve(null),
      audio.ballSe()
    ]).then(([balls, particles, foe, ballSe]) => {
      sounds = captureSounds(params, ballSe)
      const canvas = ref.current
      const ctx = canvas?.getContext('2d')
      if (!alive || !canvas || !ctx) return
      ctx.imageSmoothingEnabled = false
      const white = document.createElement('canvas')
      const px = foe?.naturalWidth || 64
      white.width = px
      white.height = px
      const wctx = white.getContext('2d')
      const start = performance.now()
      const tick = (): void => {
        if (!alive) return
        const ms = performance.now() - start
        const f = ballFrame(params, geometry, ms)
        onMon?.(f.foe.visible ? f.foe.scale : 0)
        ctx.clearRect(0, 0, sceneW * S, sceneH * S)
        // monstre sauvage : il blanchit puis rétrécit dans la balle (et revient si elle s'ouvre)
        if (foe && wctx && f.foe.visible && f.foe.scale > 0) {
          wctx.clearRect(0, 0, px, px)
          wctx.globalCompositeOperation = 'source-over'
          wctx.drawImage(foe, 0, 0, px, px)
          if (f.foe.white > 0) {
            wctx.globalCompositeOperation = 'source-atop'
            wctx.fillStyle = `rgba(255,255,255,${f.foe.white})`
            wctx.fillRect(0, 0, px, px)
          }
          const size = foeSize * f.foe.scale
          ctx.drawImage(white, (f.foe.x - size / 2) * S, (f.foe.y - size / 2) * S, size * S, size * S)
        }
        if (balls && f.ball.visible) {
          ctx.save()
          ctx.translate(f.ball.x * S, f.ball.y * S)
          ctx.rotate((f.ball.rot * Math.PI) / 180)
          if (f.ball.dim) ctx.filter = 'brightness(0.55)'
          const cell = balls.width / 3 // case de la planche : 16, ou 32 pour les Balls de Blanc 2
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
        // sons de la ROM au moment où le jeu les joue (lancer, absorption, rebonds, secousses, clic)
        while (nextSound < sounds.length && sounds[nextSound].frame <= (ms * FPS) / 1000) void audio.playSe(sounds[nextSound++].se)
        if (f.done || ms > totalMs(params) + 500) onDone()
        else raf = requestAnimationFrame(tick)
      }
      raf = requestAnimationFrame(tick)
    })
    return () => {
      alive = false
      cancelAnimationFrame(raf)
    }
    // l'animation ne se relance que pour un nouveau lancer (le composant est recréé avec une clé)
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
