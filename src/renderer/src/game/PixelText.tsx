import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { cp1252, drawableText, fontExtent, pixelScale, textWidth, type PixelFont, type PixelIcon } from '@shared/pixelFont'

// Texte et petites images en pixels nets (step 495) : dessinés à leur taille réelle dans un canevas,
// puis agrandis d'un nombre entier de fois (tous les pixels ont la même taille).

let loading: Promise<PixelFont | null> | null = null
let loaded: PixelFont | null | undefined

// Police du cadre de PV : undefined pendant le chargement, null si absente du PC.
export function useHudFont(): PixelFont | null | undefined {
  const [font, setFont] = useState(loaded)
  useEffect(() => {
    if (loaded !== undefined) return
    loading ??= window.api.getHudFont().catch(() => null)
    let live = true
    void loading.then((f) => {
      loaded = f
      if (live) setFont(f)
    })
    return () => {
      live = false
    }
  }, [])
  return font
}

// Largeur en pixels d'écran d'un élément (suit les changements de taille).
export function useWidth(ref: React.RefObject<HTMLElement | null>): number {
  const [w, setW] = useState(0)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    setW(el.clientWidth)
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(() => setW(el.clientWidth))
    ro.observe(el)
    return () => ro.disconnect()
  }, [ref])
  return w
}

const extents = new WeakMap<PixelFont, ReturnType<typeof fontExtent>>()
function extentOf(font: PixelFont): ReturnType<typeof fontExtent> {
  let e = extents.get(font)
  if (!e) extents.set(font, (e = fontExtent(font)))
  return e
}

// Couleur CSS utilisable par le canevas : « --hud-soft-rgb » = variable du thème (trois nombres).
function resolve(el: HTMLElement, color: string): string {
  if (!color.startsWith('--')) return color
  return `rgb(${getComputedStyle(el).getPropertyValue(color).trim() || '255 255 255'})`
}

const pixelated: React.CSSProperties = { imageRendering: 'pixelated', display: 'block', flex: 'none' }

interface TextProps {
  font: PixelFont
  text: string
  px: number // hauteur voulue des lettres, en pixels d'écran
  color: string
  style?: React.CSSProperties
}

export function PixelText({ font, text, px, color, style }: TextProps): React.JSX.Element {
  const ref = useRef<HTMLCanvasElement>(null)
  const t = drawableText(font, text)
  const ext = extentOf(font)
  const k = pixelScale(font, px)
  const w = Math.max(1, textWidth(font, t))
  const h = ext.bottom - ext.top + 1
  useLayoutEffect(() => {
    const c = ref.current
    const ctx = c?.getContext('2d')
    if (!c || !ctx) return
    ctx.clearRect(0, 0, c.width, c.height)
    ctx.fillStyle = resolve(c, color)
    let x = 0
    for (const ch of t) {
      const g = font.glyphs[cp1252(ch)]
      if (!g) continue
      for (let y = ext.top; y <= ext.bottom; y++) {
        const row = g.rows[y] ?? ''
        for (let i = 0; i < g.w; i++) if (row[i] === '1') ctx.fillRect(x + i, y - ext.top, 1, 1)
      }
      x += g.w
    }
  }, [font, t, color, ext])
  return <canvas ref={ref} width={w} height={h} style={{ ...pixelated, width: w * k, height: h * k, ...style }} />
}

interface IconProps {
  icon: PixelIcon
  k: number // agrandissement (le même que le nom)
  style?: React.CSSProperties
}

export function PixelIconView({ icon, k, style }: IconProps): React.JSX.Element {
  const ref = useRef<HTMLCanvasElement>(null)
  const w = icon.rows[0]?.length ?? 1
  const h = icon.rows.length
  useLayoutEffect(() => {
    const ctx = ref.current?.getContext('2d')
    if (!ctx) return
    ctx.clearRect(0, 0, w, h)
    icon.rows.forEach((r, y) =>
      [...r].forEach((v, x) => {
        const c = icon.pal[v]
        if (!c) return
        ctx.fillStyle = c
        ctx.fillRect(x, y, 1, 1)
      })
    )
  }, [icon, w, h])
  return <canvas ref={ref} width={w} height={h} style={{ ...pixelated, width: w * k, height: h * k, ...style }} />
}
