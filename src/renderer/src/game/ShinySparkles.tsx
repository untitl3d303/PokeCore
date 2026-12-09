import { useEffect, useRef } from 'react'
import type { MoveAnimGfx } from '@shared/api'
import type { ShinyAnim } from '@shared/moveAnimTypes'
import type { Point } from '@shared/moveAnimVm'
import { ShinyStars } from '@shared/shinyStars'
import { frameCanvas } from './MoveAnimation'
import { audio } from '../audio'

interface Props {
  shiny: ShinyAnim
  gfx: MoveAnimGfx
  side: 0 | 1
  center: Point // centre du sprite du monstre (GetBattlerSpriteCoord)
  sceneW: number
  sceneH: number
  onDone: () => void
}

// Étoiles + son quand un monstre Shiny entre en combat (logique : shared/shinyStars.ts).
export default function ShinySparkles({ shiny, gfx, side, center, sceneW, sceneH, onDone }: Props) {
  const ref = useRef<HTMLCanvasElement>(null)
  const done = useRef(onDone)
  done.current = onDone
  useEffect(() => {
    const g = ref.current?.getContext('2d')
    if (!g) return
    void audio.warmSe([shiny.se])
    const sim = new ShinyStars()
    let raf = 0
    let last = performance.now()
    let acc = 0
    const loop = (now: number): void => {
      acc += Math.min(100, now - last)
      last = now
      while (acc >= 1000 / 60 && !sim.done) {
        acc -= 1000 / 60
        sim.step()
        // panoramique du jeu : 63 (droite) pour l'adversaire, -64 (gauche) pour le joueur
        if (sim.sound) void audio.playSe(shiny.se, side === 1 ? 63 / 64 : -1)
      }
      g.clearRect(0, 0, sceneW, sceneH)
      for (const s of sim.stars) {
        if (s.hidden) continue
        const tpl = s.big ? shiny.big : shiny.small
        const img = frameCanvas(gfx, tpl, s.tile)
        if (img) g.drawImage(img, Math.round(center.x + s.x2 - tpl.w / 2), Math.round(center.y + s.y2 - tpl.h / 2))
      }
      if (sim.done) {
        done.current()
        return
      }
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [shiny, gfx, side, center.x, center.y, sceneW, sceneH])
  return (
    <canvas
      ref={ref}
      width={sceneW}
      height={sceneH}
      className="pointer-events-none absolute left-0 top-0 h-full w-full"
      style={{ imageRendering: 'pixelated' }}
    />
  )
}
