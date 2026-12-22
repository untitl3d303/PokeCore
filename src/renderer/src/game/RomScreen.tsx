import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { pixelFit } from '@shared/pixelFit'
import { drawGameText } from './gameText'
import type { FontData } from '@shared/battleUi'

// Écran de menu de la console (240x160) agrandi sur tout l'écran de combat. Trois couches : le fond et les textes,
// les sprites animés, puis les fenêtres posées par-dessus. Sur un écran large, le bord du fond est étiré tout autour.
// Agrandissement entier (pixelFit) : tous les pixels ont la même taille, sans lissage.
export const S = 4
export const W = 240
export const H = 160
const PAD = 160 // largeur dessinée de chaque côté (pixels console), assez pour du 32:9
const PAD_Y = 56 // idem en haut et en bas (place laissée par l'agrandissement entier)
export type Ctx = CanvasRenderingContext2D

export interface Hit {
  label: string
  x: number
  y: number
  w: number
  h: number
  onHover?: () => void
  onPick: () => void
}

interface Props {
  drawKey: string // change quand le fond ou les fenêtres sont à redessiner
  base: (g: Ctx, v: View) => void
  sprites: (g: Ctx, frame: number, v: View) => void // frame = images écoulées, à 60 par seconde
  top: (g: Ctx, v: View) => void
  hits: (v: View) => Hit[]
}

const imgs = new Map<string, HTMLImageElement>()
// Image déjà chargée, ou null en attendant (l'écran se redessine à chaque arrivée).
export function img(src: string | undefined | null): HTMLImageElement | null {
  if (!src) return null
  const have = imgs.get(src)
  if (have) return have.complete && have.naturalWidth ? have : null
  const i = new Image()
  i.onload = () => window.dispatchEvent(new Event('romscreen-image'))
  i.src = src
  imgs.set(src, i)
  return null
}

export function blit(g: Ctx, i: HTMLImageElement | null, sx: number, sy: number, w: number, h: number, x: number, y: number): void {
  if (i) g.drawImage(i, sx, sy, w, h, x * S, y * S, w * S, h * S)
}

// Place libre autour des 240x160, en pixels console : l'écran s'en sert pour remplir la fenêtre.
export interface View {
  left: number
  right: number
  top: number
  bottom: number
}

// Fond du Sac et ses bords prolongés. Les rayures (motif de 4 lignes du bord gauche) continuent en haut.
// stripes : elles continuent aussi à gauche et en bas (sac de Hoenn : la bulle de description touche le bord, elle ne
// doit pas s'étirer) ; sinon le bas est le bandeau de description, dont le liseré reste au bord de la fenêtre.
export function backdrop(g: Ctx, i: HTMLImageElement | null, v: View, stripes = false): void {
  if (!i) return
  const line = (sy: number, y: number, h = 1): void => g.drawImage(i, 0, sy, 1, 1, -PAD * S, y * S, (W + 2 * PAD) * S, h * S)
  for (let y = -v.top; y < 0; y++) line(((y % 4) + 4) % 4, y)
  if (stripes) for (let y = 0; y < H; y += 8) g.drawImage(i, 0, 0, 1, 8, -PAD * S, y * S, PAD * S, 8 * S)
  else g.drawImage(i, 0, 0, 1, H, -PAD * S, 0, PAD * S, H * S)
  g.drawImage(i, W - 1, 0, 1, H, W * S, 0, PAD * S, H * S)
  blit(g, i, 0, 0, W, H, 0, 0)
  if (stripes) for (let y = 0; y < v.bottom; y++) line(y % 4, H + y)
  else if (v.bottom > 0) {
    line(H - 4, H - 3, v.bottom)
    for (const n of [3, 2, 1]) line(H - n, H + v.bottom - n)
  }
}

// Fond de l'écran Équipe : bordure unie en haut, à gauche et en bas, rayures (motif de 2 lignes) au milieu.
// La bordure suit les bords de la fenêtre, les rayures remplissent le reste.
export function partyBackdrop(g: Ctx, i: HTMLImageElement | null, v: View): void {
  if (!i) return
  const C = 40 // coins gardés tels quels
  const end = H + v.bottom + ((v.top + v.bottom) % 2) // les rayures du bas prolongent celles du haut
  const rows = (sy: number, h: number, y: number): void => {
    g.drawImage(i, 0, sy, C, h, -v.left * S, y * S, C * S, h * S)
    g.drawImage(i, C, sy, 1, h, (C - v.left) * S, y * S, (W + v.left + v.right - C) * S, h * S)
  }
  for (let y = C - v.top; y < end - C; y += 2) rows(C, 2, y)
  rows(0, C, -v.top)
  rows(H - C, C, end - C)
}

// Fenêtre : cadre 3x3 tuiles de la ROM autour d'un contenu de w x h.
export function windowFrame(g: Ctx, i: HTMLImageElement | null, x: number, y: number, w: number, h: number): void {
  if (!i) return
  const xs = [[0, x - 8, 8], [8, x, w], [16, x + w, 8]]
  const ys = [[0, y - 8, 8], [8, y, h], [16, y + h, 8]]
  for (const [sy, dy, dh] of ys) for (const [sx, dx, dw] of xs) g.drawImage(i, sx, sy, 8, 8, dx * S, dy * S, dw * S, dh * S)
}

export const WIN_INK: [string, string] = ['#636363', '#d6d6ce'] // textes des fenêtres blanches de la ROM
export function text(g: Ctx, font: FontData, s: string, x: number, y: number, c: [string, string], squeeze = 1): number {
  return drawGameText(g, font, s, x, y, c[0], c[1], S, squeeze)
}

export default function RomScreen({ drawKey, base, sprites, top, hits }: Props) {
  const refs = [useRef<HTMLCanvasElement>(null), useRef<HTMLCanvasElement>(null), useRef<HTMLCanvasElement>(null)]
  const area = useRef<HTMLDivElement>(null)
  const [fit, setFit] = useState({ scale: 1, x: 0, y: 0, w: W, h: H })
  useLayoutEffect(() => {
    const el = area.current
    if (!el) return
    const measure = (): void => {
      const r = el.getBoundingClientRect()
      setFit({ ...pixelFit(r, window.devicePixelRatio || 1, W, H), w: r.width, h: r.height })
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    window.addEventListener('resize', measure) // le zoom de Windows peut changer sans que la zone change
    return () => {
      ro.disconnect()
      window.removeEventListener('resize', measure)
    }
  }, [])
  const room = (px: number, max: number): number => Math.min(max, Math.max(0, Math.ceil(px / fit.scale - 0.01)))
  const v: View = { left: room(fit.x, PAD), right: room(fit.w - fit.x - W * fit.scale, PAD), top: room(fit.y, PAD_Y), bottom: room(fit.h - fit.y - H * fit.scale, PAD_Y) }
  const draw = useRef({ base, sprites, top, v })
  draw.current = { base, sprites, top, v }
  const paint = (k: 0 | 1 | 2, fn: (g: Ctx) => void): void => {
    const g = refs[k].current?.getContext('2d')
    if (!g) return
    g.setTransform(1, 0, 0, 1, 0, 0)
    g.clearRect(0, 0, (W + 2 * PAD) * S, (H + 2 * PAD_Y) * S)
    g.setTransform(1, 0, 0, 1, PAD * S, PAD_Y * S)
    g.imageSmoothingEnabled = false
    fn(g)
  }
  useEffect(() => {
    const all = (): void => {
      paint(0, (g) => draw.current.base(g, draw.current.v))
      paint(2, (g) => draw.current.top(g, draw.current.v))
    }
    all()
    window.addEventListener('romscreen-image', all)
    return () => window.removeEventListener('romscreen-image', all)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drawKey, v.left, v.right, v.top, v.bottom])
  useEffect(() => {
    const t0 = performance.now()
    let last = -1
    let raf = 0
    const step = (): void => {
      const f = Math.floor(((performance.now() - t0) * 60) / 1000)
      if (f >> 1 !== last) {
        last = f >> 1
        paint(1, (g) => draw.current.sprites(g, f, draw.current.v))
      }
      raf = requestAnimationFrame(step)
    }
    step()
    return () => cancelAnimationFrame(raf)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  return (
    <div ref={area} className="absolute inset-0 z-20 overflow-hidden bg-black">
      <div className="absolute" style={{ left: fit.x, top: fit.y, width: W * fit.scale, height: H * fit.scale }}>
        {refs.map((r, i) => (
          <canvas
            key={i}
            ref={r}
            width={(W + 2 * PAD) * S}
            height={(H + 2 * PAD_Y) * S}
            className="absolute max-w-none"
            style={{ left: -PAD * fit.scale, top: -PAD_Y * fit.scale, width: (W + 2 * PAD) * fit.scale, height: (H + 2 * PAD_Y) * fit.scale, imageRendering: 'pixelated' }}
          />
        ))}
        {hits(v).map((h, i) => (
          <button
            key={i}
            type="button"
            tabIndex={-1}
            aria-label={h.label}
            className="absolute cursor-pointer bg-transparent"
            style={{ left: `${(h.x / W) * 100}%`, top: `${(h.y / H) * 100}%`, width: `${(h.w / W) * 100}%`, height: `${(h.h / H) * 100}%` }}
            onMouseMove={h.onHover}
            onClick={(e) => {
              e.currentTarget.blur()
              h.onPick()
            }}
          />
        ))}
      </div>
    </div>
  )
}
