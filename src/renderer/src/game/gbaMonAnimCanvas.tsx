import { useEffect, useMemo, useRef, useState } from 'react'
import { AFFINE_SIZE, drawTick, type MonAnims, type MonTick } from '@shared/monAnim'
import type { EntryCue } from './useBattlePlayback'

// Entrée animée d'une créature (Émeraude) : une toile de 128x128 pixels console centrée sur le cadre 64x64 de l'image
// fixe, agrandie comme elle. L'image fixe (children) reprend sa place à la fin.

const FRAME = 1000 / 60

interface Props {
  sheet: string
  ticks: MonTick[]
  cue: EntryCue // entrée en cours : jouée une seule fois, même si le composant est recréé
  alt: string
  children: React.ReactNode
}

export default function GbaMonAnim({ sheet, ticks, cue, alt, children }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [over, setOver] = useState<EntryCue | null>(null)
  const playing = !cue.done && over !== cue

  useEffect(() => {
    const c = canvas.current
    const g = c?.getContext('2d')
    const frame = c?.parentElement?.parentElement // le cadre du monstre porte les effets d'entrée (glissade, sortie de Ball)
    if (!playing || !c || !g) return
    const out = g.createImageData(AFFINE_SIZE, AFFINE_SIZE)
    let src: ImageData | null = null
    let raf = 0
    let start = 0
    const draw = (i: number): void => {
      if (!src) return
      const tick = ticks[i]
      drawTick(src.data, src.width, tick, out.data)
      g.putImageData(out, 0, 0)
      c.style.left = `${((tick[1] - 32) / 64) * 100}%`
      c.style.top = `${((tick[2] - 32) / 64) * 100}%`
    }
    const step = (now: number): void => {
      raf = requestAnimationFrame(step)
      if (!start) {
        if (frame?.getAnimations().length) return // le monstre n'a pas fini d'entrer
        start = now
        cue.cry?.()
        cue.cry = undefined
      }
      const i = Math.floor((now - start) / FRAME)
      if (i < ticks.length) return draw(i)
      cue.done = true
      setOver(cue)
    }
    const img = new Image()
    img.onload = () => {
      const off = document.createElement('canvas')
      off.width = img.width
      off.height = img.height
      const o = off.getContext('2d', { willReadFrequently: true })
      if (!o) return
      o.drawImage(img, 0, 0)
      src = o.getImageData(0, 0, img.width, img.height)
      draw(0)
      raf = requestAnimationFrame(step)
    }
    img.src = sheet
    return () => {
      img.onload = null
      cancelAnimationFrame(raf)
    }
  }, [playing, sheet, ticks, cue])

  if (!playing) return <>{children}</>
  return (
    <div className="relative h-full w-full">
      <canvas ref={canvas} width={AFFINE_SIZE} height={AFFINE_SIZE} role="img" aria-label={alt} className="absolute max-w-none" style={{ width: '200%', height: '200%', left: '-50%', top: '-50%', imageRendering: 'pixelated' }} />
    </div>
  )
}

/** Hors combat (résumé, fin d'évolution) : l'entrée de face jouée une fois ; image fixe sans animation connue. */
export function MonFrontOnce({ anim, src, alt, className, onStart }: { anim: MonAnims | undefined; src: string; alt: string; className: string; onStart?: () => void }) {
  const cue = useMemo<EntryCue>(() => ({ cry: onStart }), [anim])
  const picture = <img src={src} alt={alt} draggable={false} className="h-full w-full" style={{ imageRendering: 'pixelated' }} />
  return (
    <div className={className}>
      {anim ? (
        <GbaMonAnim sheet={anim.front.sheet} ticks={anim.front.ticks} cue={cue} alt={alt}>
          {picture}
        </GbaMonAnim>
      ) : (
        picture
      )}
    </div>
  )
}
