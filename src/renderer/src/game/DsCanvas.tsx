import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import type { Img } from '@shared/dsImg'

// Une image composée en pixels de la console, affichée avec k points d'écran par pixel : rien d'étiré ni de lissé.
// `cover` : la caméra d'un combat 3D évite ce cadre.
export default function DsCanvas({ img, k, dpr, style, cover }: { img: Img; k: number; dpr: number; style?: CSSProperties; cover?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const small = useRef<HTMLCanvasElement | null>(null) // l'image à sa taille d'origine, réutilisée à chaque dessin
  useLayoutEffect(() => {
    const g = ref.current?.getContext('2d')
    if (!g) return
    const source = (small.current ??= document.createElement('canvas'))
    if (source.width !== img.width) source.width = img.width
    if (source.height !== img.height) source.height = img.height
    source.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(img.rgba), img.width, img.height), 0, 0)
    g.imageSmoothingEnabled = false
    g.clearRect(0, 0, img.width * k, img.height * k)
    g.drawImage(source, 0, 0, img.width * k, img.height * k)
  }, [img, k])
  return (
    <canvas
      ref={ref}
      data-cover={cover ? '' : undefined}
      width={img.width * k}
      height={img.height * k}
      style={{ display: 'block', maxWidth: 'none', width: (img.width * k) / dpr, height: (img.height * k) / dpr, imageRendering: 'pixelated', ...style }}
    />
  )
}

/** Rang dans une suite d'images jouée en boucle ; `times` : durée de chacune en 1/60 s. */
export function useLoop(times: number[] | undefined, on: boolean): number {
  const [n, setN] = useState(0)
  useLayoutEffect(() => {
    if (on) setN(0)
  }, [on])
  useLayoutEffect(() => {
    if (!on || !times?.length) return
    const t = setTimeout(() => setN((n + 1) % times.length), (times[n] * 1000) / 60)
    return () => clearTimeout(t)
  }, [on, n, times])
  return on ? n : 0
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
