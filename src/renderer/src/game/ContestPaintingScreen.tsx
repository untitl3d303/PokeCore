// Tableau d'un gagnant de concours (Hall, Musée ou artiste), comme la console : cadre de la catégorie (ou du Hall), image du monstre retouchée
// par l'effet de la catégorie (calculé par le processus principal avec la fonction du jeu), légende dans le cadre blanc, fondu en mosaïque.
// Cadres, palette et légendes viennent de la ROM (contest.json, champ hall).
import { useEffect, useRef, useState } from 'react'
import type { ContestHallPayload, PaintingInfo } from '@shared/contestHallGfx'
import { isBackKey } from './controls'
import { isConfirmKey } from './menuNav'
import { placeStyle } from './blenderText'

const W = 240
const H = 160
const FADE = 30 // images du fondu de mosaïque (valeur 15 à 0)
const bytes = (b64: string): Uint8Array => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))
const css = (c: number): string => `rgb(${Math.round(((c & 31) * 255) / 31)},${Math.round((((c >> 5) & 31) * 255) / 31)},${Math.round((((c >> 10) & 31) * 255) / 31)})`

// Cadre : grille 32 x 32 de cases 4 bits, palette de 8 x 16 couleurs
function drawFrame(img: ImageData, hall: ContestHallPayload, k: number): void {
  const g = hall.hall.painting
  const tiles = bytes(g.tiles[k])
  const map = bytes(g.maps[k])
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const e = map[((y >> 3) * 32 + (x >> 3)) * 2] | (map[((y >> 3) * 32 + (x >> 3)) * 2 + 1] << 8)
      const tx = e & 0x400 ? 7 - (x & 7) : x & 7
      const ty = e & 0x800 ? 7 - (y & 7) : y & 7
      const b = tiles[(e & 0x3ff) * 32 + ty * 4 + (tx >> 1)] ?? 0
      const c = g.pal[(e >> 12) * 16 + (tx & 1 ? b >> 4 : b & 15)] ?? 0
      const o = (y * W + x) * 4
      img.data[o] = ((c & 31) * 255) / 31
      img.data[o + 1] = (((c >> 5) & 31) * 255) / 31
      img.data[o + 2] = (((c >> 10) & 31) * 255) / 31
      img.data[o + 3] = 255
    }
}

// Image peinte 64 x 64 en (88, 24) ; mosaïque : chaque bloc prend la couleur de son coin haut gauche (bloc = valeur + 1)
function drawPicture(img: ImageData, rgba: Uint8ClampedArray, mosaic: number): void {
  const bs = mosaic + 1
  for (let y = 0; y < 64; y++)
    for (let x = 0; x < 64; x++) {
      const i = ((y - (y % bs)) * 64 + (x - (x % bs))) * 4
      if (rgba[i + 3] === 0) continue
      img.data.set(rgba.subarray(i, i + 4), ((24 + y) * W + 88 + x) * 4)
    }
}

export const captionOf = (p: PaintingInfo, hall: ContestHallPayload): string => {
  const g = hall.hall.painting
  if (p.kind === 'artist') return ''
  if (p.kind === 'hall') return g.hallCaption.replace('{STR1}', `${hall.categories[p.category] ?? ''} ${hall.ranks[p.rank] ?? ''}`.trim()).replace('{STR2}', p.trainer).replace('{STR3}', p.nickname)
  return (g.museumCaptions[p.caption] ?? '').replace('{STR1}', p.nickname)
}

export default function ContestPaintingScreen({ n, onDone }: { n: number; onDone: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [d, setD] = useState<{ hall: ContestHallPayload; p: PaintingInfo } | null>(null)
  const [text, setText] = useState('')
  const state = useRef({ closing: false })
  const doneRef = useRef(onDone)
  doneRef.current = onDone

  useEffect(() => {
    let cancelled = false
    void Promise.all([window.api.contestHall(), window.api.contestPainting(n)]).then(([hall, p]) => {
      if (cancelled) return
      if (!hall || !p) return doneRef.current()
      setText(captionOf(p, hall))
      setD({ hall, p })
    })
    return () => {
      cancelled = true
    }
  }, [n])

  useEffect(() => {
    if (!d) return
    const ctx = canvas.current?.getContext('2d')
    if (!ctx) return
    const img = ctx.createImageData(W, H)
    const frameKind = d.p.kind === 'hall' ? 5 : Math.max(0, Math.min(4, d.p.category))
    drawFrame(img, d.hall, frameKind)
    let f = 0
    let raf = 0
    let last = performance.now()
    let acc = 0
    const paint = (mosaic: number): void => {
      const copy = new ImageData(new Uint8ClampedArray(img.data), W, H)
      if (d.p.rgba) drawPicture(copy, d.p.rgba, mosaic)
      ctx.putImageData(copy, 0, 0)
    }
    const loop = (now: number): void => {
      acc += Math.min(now - last, 250)
      last = now
      while (acc >= 1000 / 60) {
        acc -= 1000 / 60
        f = Math.min(FADE, f + 1)
        if (state.current.closing && f >= FADE) return doneRef.current()
      }
      const m = state.current.closing ? Math.floor(f / 2) : Math.floor((FADE - f) / 2)
      paint(m)
      raf = requestAnimationFrame(loop)
    }
    // fondu d'arrivée puis attente ; la sortie refait le fondu dans l'autre sens
    const onKey = (e: KeyboardEvent): void => {
      if (!(isConfirmKey(e.keyCode) || isBackKey(e))) return
      e.preventDefault()
      if (f >= FADE && !state.current.closing) {
        state.current.closing = true
        f = 0
      }
    }
    window.addEventListener('keydown', onKey)
    raf = requestAnimationFrame(loop)
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('keydown', onKey)
    }
  }, [d])

  if (!d) return <div className="absolute inset-0 z-30 bg-black" />
  return (
    <div className="absolute inset-0 z-40 flex items-center justify-center bg-black">
      <div className="relative aspect-[3/2] max-h-full w-full max-w-[min(100%,144vh)]">
        <canvas ref={canvas} width={W} height={H} className="h-full w-full" style={{ imageRendering: 'pixelated' }} />
        {text && (
          <div className="absolute flex items-center justify-center whitespace-pre-line text-center font-semibold leading-tight" style={{ ...placeStyle(16, 112, 208, 32), color: css(0x2d6b), fontSize: 'clamp(8px, 1.9vw, 20px)' }}>
            {text}
          </div>
        )}
      </div>
    </div>
  )
}
