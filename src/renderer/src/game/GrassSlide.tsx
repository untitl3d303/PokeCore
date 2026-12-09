import { useEffect, useRef, useState } from 'react'
import { ENTRY_W, grassSlideAt } from '@shared/battleIntro'

interface Props {
  src: string // calque d'entrée du décor (256x112, lu dans la ROM)
  sceneW: number
  sceneH: number
}

// Hautes herbes qui défilent au début du combat puis descendent sous la boîte de texte (glissade 1 de la ROM, 60 images/s).
export default function GrassSlide({ src, sceneW, sceneH }: Props) {
  const ref = useRef<HTMLCanvasElement>(null)
  const [done, setDone] = useState(false)
  useEffect(() => {
    const canvas = ref.current
    const g = canvas?.getContext('2d')
    if (!canvas || !g) return
    const img = new Image()
    let raf = 0
    let start = 0
    const draw = (now: number): void => {
      if (!start) start = now
      const p = grassSlideAt(Math.floor(((now - start) * 60) / 1000))
      if (!p) {
        setDone(true)
        return
      }
      g.clearRect(0, 0, sceneW, sceneH)
      // le calque se répète tous les 256 pixels
      for (let x = -p.x; x < sceneW; x += ENTRY_W) g.drawImage(img, x, p.y)
      raf = requestAnimationFrame(draw)
    }
    img.onload = () => {
      raf = requestAnimationFrame(draw)
    }
    img.src = src
    return () => cancelAnimationFrame(raf)
  }, [src, sceneW, sceneH])
  if (done) return null
  return <canvas ref={ref} width={sceneW} height={sceneH} className="pointer-events-none absolute inset-0 h-full w-full" style={{ imageRendering: 'pixelated' }} />
}
