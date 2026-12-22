import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import type { Img } from '@shared/dsImg'

// Une image composée en pixels de la console, affichée avec k points d'écran par pixel : rien d'étiré ni de lissé.
export default function DsCanvas({ img, k, dpr, style }: { img: Img; k: number; dpr: number; style?: CSSProperties }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useLayoutEffect(() => {
    const g = ref.current?.getContext('2d')
    if (!g) return
    const source = document.createElement('canvas')
    source.width = img.width
    source.height = img.height
    source.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(img.rgba), img.width, img.height), 0, 0)
    g.imageSmoothingEnabled = false
    g.clearRect(0, 0, img.width * k, img.height * k)
    g.drawImage(source, 0, 0, img.width * k, img.height * k)
  }, [img, k])
  return (
    <canvas
      ref={ref}
      width={img.width * k}
      height={img.height * k}
      style={{ display: 'block', maxWidth: 'none', width: (img.width * k) / dpr, height: (img.height * k) / dpr, imageRendering: 'pixelated', ...style }}
    />
  )
}

// Flèche « suite » : ses trois images en aller-retour, comme sur la console.
const FRAMES = [0, 1, 2, 1]
export function useArrowFrame(on: boolean): number | undefined {
  const [n, setN] = useState(0)
  useLayoutEffect(() => {
    if (!on) return
    const t = setInterval(() => setN((v) => v + 1), 133)
    return () => clearInterval(t)
  }, [on])
  return on ? FRAMES[n % FRAMES.length] : undefined
}
