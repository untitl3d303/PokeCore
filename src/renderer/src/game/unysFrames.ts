// Boucle d'images commune aux scènes d'Unys (60 images par seconde) et chargement d'un sprite en pixels.
import { useEffect, type RefObject } from 'react'
import type { Img } from '@shared/dsImg'

export async function pixelsOf(url: string): Promise<Img> {
  const image = new Image()
  image.src = url
  await image.decode()
  const c = document.createElement('canvas')
  ;[c.width, c.height] = [image.naturalWidth, image.naturalHeight]
  const g = c.getContext('2d')!
  g.drawImage(image, 0, 0)
  return { width: c.width, height: c.height, rgba: new Uint8Array(g.getImageData(0, 0, c.width, c.height).data) }
}

/** `frame` avance d'une image et rend de quoi la dessiner, ou null quand la scène est finie. Le dessin, lent, n'est fait
 *  que pour la dernière image en retard : la scène garde son rythme sur une petite machine. */
export function useFrames(canvas: RefObject<HTMLCanvasElement | null>, frame: (() => (() => Img) | null) | null): void {
  useEffect(() => {
    if (!frame) return
    const step = 1000 / 60
    let raf = 0
    let last = performance.now()
    let acc = step
    const tick = (now: number): void => {
      acc = Math.min(acc + now - last, step * 4)
      last = now
      let paint: (() => Img) | null = null
      let ended = false
      while (acc >= step && !ended) {
        acc -= step
        const next = frame()
        if (next) paint = next
        else ended = true
      }
      const g = canvas.current?.getContext('2d')
      if (paint && g) {
        const img = (paint as () => Img)()
        const data = g.createImageData(img.width, img.height)
        data.data.set(img.rgba)
        g.putImageData(data, 0, 0)
      }
      if (!ended) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [frame, canvas])
}
