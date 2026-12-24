import { useEffect, useRef } from 'react'
import { DOME_H, DOME_W, drawSprite } from '@shared/domeRender'

const bytes = (s: string): Uint8Array => Uint8Array.from(atob(s), (c) => c.charCodeAt(0))
interface Piece { x: number; y0: number; y: number; frame: number; speed: number; amp: number; phase: number }

// Confettis de la victoire au Dôme (images de la ROM), par-dessus la carte sans bloquer le script.
export default function DomeConfetti({ onDone }: { onDone: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const doneRef = useRef(onDone)
  doneRef.current = onDone
  useEffect(() => {
    let alive = true
    let raf = 0
    void window.api.domeView().then((view) => {
      const art = view?.art.confetti
      const ctx = canvas.current?.getContext('2d')
      if (!alive) return
      if (!art || !ctx) return doneRef.current()
      const tiles = bytes(art.tiles)
      const pal = bytes(art.pal)
      const pieces: Piece[] = []
      let frame = 0
      let last = performance.now()
      const tick = (now: number): void => {
        // 60 images par seconde, comme le jeu
        for (; now - last >= 1000 / 60; last += 1000 / 60) {
          if (frame < 180 && frame % 3 === 0) {
            const y = -Math.floor(Math.random() * 8)
            pieces.push({ x: Math.floor(Math.random() * DOME_W), y0: y, y, frame: Math.floor(Math.random() * 17), speed: Math.random() < 0.25 ? 2 : 1, amp: 8 + Math.floor(Math.random() * 4), phase: 0 })
          }
          frame++
          for (let i = pieces.length - 1; i >= 0; i--) {
            const p = pieces[i]
            p.y += p.speed
            p.phase = (p.phase + 4) & 255
            if (p.y - p.y0 > 110) pieces.splice(i, 1)
          }
        }
        const px = new Uint8ClampedArray(DOME_W * DOME_H * 4)
        for (const p of pieces) drawSprite(px, tiles, pal, p.frame, 1, 1, p.x + Math.round(Math.sin((p.phase * Math.PI) / 128) * p.amp), p.y)
        ctx.putImageData(new ImageData(px, DOME_W, DOME_H), 0, 0)
        if (frame > 180 && pieces.length === 0) return doneRef.current()
        raf = requestAnimationFrame(tick)
      }
      raf = requestAnimationFrame(tick)
    })
    return () => {
      alive = false
      cancelAnimationFrame(raf)
    }
  }, [])
  return <canvas ref={canvas} width={DOME_W} height={DOME_H} className="pointer-events-none absolute inset-0 z-30 h-full w-full" style={{ imageRendering: 'pixelated' }} />
}
