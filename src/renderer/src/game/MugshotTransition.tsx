import { useEffect, useRef } from 'react'
import type { MugshotView } from '@shared/api'
import {
  FOE_Y_OFFSET,
  MUG_BG_W,
  MUG_H,
  MUG_W,
  PLAYER_START,
  bannerEdges,
  bannerScroll,
  darkAt,
  mugshotTimeline,
  pathAt,
  whiteAt
} from '@shared/mugshot'
import { GRAY, grayAt, introFrames } from '@shared/transitionFrames'
import { audio } from '../audio'
import { transitionWidth } from './transitionDraw'

// Transition « portrait » du Conseil 4 / Champion, dessinée par-dessus la carte (écran de la console 240x160).
// Les bandes et les images viennent de la ROM (cache) ; le déroulé est celui de shared/mugshot.ts.

function load(b64: string | null): Promise<HTMLImageElement | null> {
  if (!b64) return Promise.resolve(null)
  return new Promise((ok) => {
    const img = new Image()
    img.onload = () => ok(img)
    img.onerror = () => ok(null)
    img.src = `data:image/png;base64,${b64}`
  })
}

// Ligne y du motif (256 px, répété) sur [x0, x1) de l'écran, décalé de `scroll`.
function bgRow(ctx: CanvasRenderingContext2D, bg: HTMLImageElement, y: number, x0: number, x1: number, scroll: number): void {
  let x = x0
  while (x < x1) {
    const sx = (((x + scroll) % MUG_BG_W) + MUG_BG_W) % MUG_BG_W
    const w = Math.min(x1 - x, MUG_BG_W - sx)
    ctx.drawImage(bg, sx, y, w, 1, x, y, w, 1)
    x += w
  }
}

// Moitié haute (64x32) de l'image, agrandie (2x sauf certains portraits d'Émeraude), centrée sur (cx, cy).
function portrait(ctx: CanvasRenderingContext2D, img: HTMLImageElement | null, cx: number, cy: number, flip: boolean, scale = 2): void {
  if (!img) return
  ctx.save()
  ctx.translate(cx, cy)
  if (flip) ctx.scale(-1, 1)
  ctx.drawImage(img, 0, 0, 64, 32, -32 * scale, -16 * scale, 64 * scale, 32 * scale)
  ctx.restore()
}

export default function MugshotTransition({ view, fades, onDone }: { view: MugshotView; fades: number; onDone: () => void }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    let alive = true
    let raf = 0
    const cv = ref.current
    // largeur à la proportion de la fenêtre (16/9...) ; les positions du jeu (240 px) sont étirées par k
    const W = cv ? transitionWidth(cv.clientWidth, cv.clientHeight) : MUG_W
    if (cv) cv.width = W
    const k = W / MUG_W
    const ctx = cv?.getContext('2d')
    const foeStart: [number, number] = [view.coord[0] - 32, view.coord[1] + FOE_Y_OFFSET]
    const tl = mugshotTimeline(foeStart[0])
    void Promise.all([load(view.bg), load(view.foe), load(view.player)]).then(([bg, foe, player]) => {
      if (!alive) return
      if (!ctx || !bg) {
        onDone()
        return
      }
      ctx.imageSmoothingEnabled = false
      const start = performance.now()
      const intro = introFrames(fades)
      let sounded = false
      const tick = (): void => {
        if (!alive) return
        const g = Math.floor(((performance.now() - start) * 60) / 1000)
        const f = g - intro
        if (f < 0) {
          // voiles gris sur la carte, comme avant toutes les transitions
          ctx.clearRect(0, 0, W, MUG_H)
          ctx.fillStyle = `rgba(${GRAY},${GRAY},${GRAY},${grayAt(g, fades)})`
          ctx.fillRect(0, 0, W, MUG_H)
          raf = requestAnimationFrame(tick)
          return
        }
        if (!sounded && f >= tl.foeStart) {
          sounded = true
          if (view.se !== null) void audio.playSe(view.se)
        }
        ctx.clearRect(0, 0, W, MUG_H)
        if (f >= tl.blackStart) {
          ctx.fillStyle = '#fff'
          ctx.fillRect(0, 0, W, MUG_H)
          ctx.fillStyle = `rgba(0,0,0,${darkAt(f, tl.blackStart) / 16})`
          ctx.fillRect(0, 0, W, MUG_H)
        } else {
          const edges = bannerEdges(f)
          const [topScroll, bottomScroll] = bannerScroll(f)
          for (let y = 0; y < MUG_H; y++) {
            const top = y < MUG_H / 2
            const i = top ? y : y - MUG_H / 2
            const x0 = edges && !top ? Math.round(edges.bottom[i] * k) : 0
            const x1 = edges && top ? Math.round(edges.top[i] * k) : W
            bgRow(ctx, bg, y, x0, x1, top ? topScroll : bottomScroll)
          }
          const fx = pathAt(tl.foe, tl.foeStart, f, foeStart[0])
          const px = pathAt(tl.player, tl.playerStart, f, PLAYER_START[0])
          if (fx !== null) portrait(ctx, foe, Math.round(fx * k), foeStart[1], false, view.scale)
          if (px !== null) portrait(ctx, player, Math.round(px * k), PLAYER_START[1], true)
          if (f >= tl.whiteStart)
            for (let y = 0; y < MUG_H; y++) {
              const w = whiteAt(y, f, tl.whiteStart)
              if (!w) continue
              ctx.fillStyle = `rgba(255,255,255,${w / 16})`
              ctx.fillRect(0, y, W, 1)
            }
        }
        if (f >= tl.end) onDone()
        else raf = requestAnimationFrame(tick)
      }
      raf = requestAnimationFrame(tick)
    })
    return () => {
      alive = false
      cancelAnimationFrame(raf)
    }
    // jouée une seule fois, à la création du composant
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  return (
    <canvas
      ref={ref}
      width={MUG_W}
      height={MUG_H}
      className="pointer-events-none absolute inset-0 z-40 h-full w-full"
      style={{ imageRendering: 'pixelated' }}
    />
  )
}
