import { useEffect, useRef } from 'react'
import { canvas as blank, textW, write, type Img } from '@shared/dsImg'
import { GAME_FPS } from '@shared/gen4Encounter'
import type { Placed } from '@shared/gen4Encounter/draw'
import { encounterPlayer } from '@shared/gen4Encounter/player'
import type { G4Transition } from '@shared/gen4Scene'
import { useDsSkin } from './dsSkin'
import { snapshotMap } from './transitionDraw'

// Entrée en combat à Platine : les images de la console (30 par seconde) calculées sur la carte figée.

type Art = NonNullable<G4Transition['encounter']>

async function decode(src: string): Promise<Img> {
  const img = new Image()
  img.src = src
  await img.decode()
  const c = document.createElement('canvas')
  c.width = img.width
  c.height = img.height
  const g = c.getContext('2d', { willReadFrequently: true })!
  g.drawImage(img, 0, 0)
  return { width: c.width, height: c.height, rgba: new Uint8Array(g.getImageData(0, 0, c.width, c.height).data.buffer) }
}

export default function Gen4Encounter({ art, onDone }: { art: Art; onDone: () => void }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const skin = useDsSkin()
  const font = useRef(skin)
  font.current = skin
  useEffect(() => {
    let alive = true
    let raf = 0
    const cv = ref.current
    const g = cv?.getContext('2d', { willReadFrequently: true })
    if (!cv || !g) return onDone()
    // un nombre entier de points de l'écran par pixel de console : la toile couvre la fenêtre et déborde au besoin
    const host = cv.parentElement
    const dpr = window.devicePixelRatio || 1
    const cw = host?.clientWidth || 256
    const ch = host?.clientHeight || 192
    const k = Math.max(1, Math.floor(Math.min((cw * dpr) / 256, (ch * dpr) / 192) + 0.001))
    const W = Math.ceil((cw * dpr) / k)
    const H = Math.ceil((ch * dpr) / k)
    cv.width = W
    cv.height = H
    cv.style.width = `${(W * k) / dpr}px`
    cv.style.height = `${(H * k) / dpr}px`
    // la carte est prise tout de suite, et reste à l'écran pendant le décodage des images
    const snap = snapshotMap(Math.round((W * 160) / H))
    g.imageSmoothingEnabled = false
    if (snap) g.drawImage(snap, 0, 0, W, H)
    const map: Img = { width: W, height: H, rgba: new Uint8Array(g.getImageData(0, 0, W, H).data.buffer) }
    const names = Object.keys(art.images)
    void Promise.all(names.map((n) => decode(art.images[n].src)))
      .then((imgs) => {
        if (!alive) return
        const images: Record<string, Placed> = {}
        names.forEach((n, i) => (images[n] = { ...imgs[i], x: art.images[n].x, y: art.images[n].y }))
        const skinFont = font.current?.fonts.message
        if (skinFont && art.name && art.ink) {
          const label = blank(textW(skinFont, art.name) + 4, 18)
          write(label, skinFont, art.name, 1, 1, { ink: art.ink[0], shadow: art.ink[1], paper: null })
          images.name = { ...label, x: 0, y: 0 }
        }
        const out = g.createImageData(W, H)
        const spas = art.particles.map((b) => Uint8Array.from(atob(b), (c) => c.charCodeAt(0)))
        const player = encounterPlayer(art.spec, map, { width: W, height: H, rgba: new Uint8Array(out.data.buffer) }, images, spas)
        const start = performance.now()
        const tick = (): void => {
          if (!alive) return
          const wanted = Math.floor(((performance.now() - start) * GAME_FPS) / 1000)
          if (player.seek(wanted)) g.putImageData(out, 0, 0)
          if (wanted > player.length) onDone()
          else raf = requestAnimationFrame(tick)
        }
        raf = requestAnimationFrame(tick)
      })
      .catch((e) => {
        console.error('transition Platine :', e)
        if (alive) onDone()
      })
    return () => {
      alive = false
      cancelAnimationFrame(raf)
    }
    // jouée une seule fois, à la création du composant
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  return (
    <div className="pointer-events-none absolute inset-0 z-40 flex items-center justify-center overflow-hidden">
      <canvas ref={ref} width={256} height={192} className="max-w-none shrink-0" style={{ imageRendering: 'pixelated' }} />
    </div>
  )
}
