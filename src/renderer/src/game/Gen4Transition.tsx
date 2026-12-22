import { useEffect, useRef } from 'react'
import { canvas as blank, textW, write } from '@shared/dsImg'
import type { G4Image, G4Transition } from '@shared/gen4Scene'
import { useDsSkin, type DsSkin } from './dsSkin'
import { drawEffect } from './gen4TransitionFx'
import { snapshotMap } from './transitionDraw'

// Entrée en combat à Sinnoh : les temps de la console (images à 60 par seconde) sur la carte figée, écran VS
// des Champions, du Conseil 4 et de la Maîtresse, sigle de la Team Galaxie. Écran de 192 lignes, élargi à la fenêtre.

const LINES = 192
const MS = 1000 / 60

type Art = Partial<Record<keyof G4Transition['images'], { img: HTMLImageElement; at: G4Image }>>

interface State {
  white: number
  black: number
  banner: number // part ouverte du bandeau
  vs: number // images depuis l'arrivée du sigle ; -1 = pas là
  face: number | null // abscisse du portrait adverse
  colors: boolean
  hero: number | null
  name: boolean
  zoom: number
}

const lerp = (a: number, b: number, p: number): number => a + (b - a) * p

// État de l'écran à l'image `frame` : les temps passés sont finis, le temps en cours à mi-chemin.
function stateAt(t: G4Transition, frame: number): { state: State; effect: { op: string; p: number }[] } {
  const s: State = { white: 0, black: 0, banner: 0, vs: -1, face: null, colors: false, hero: null, name: false, zoom: 1 }
  const effect: { op: string; p: number }[] = []
  let start = 0
  for (const step of t.steps) {
    if (frame < start) break
    const age = frame - start
    const p = step.frames ? Math.min(1, age / step.frames) : 1
    start += step.frames
    switch (step.op) {
      case 'eclair-blanc': s.white = p < 1 ? Math.sin(p * Math.PI) : 0; break
      case 'eclairs': if (p < 1) { s.white = p < 0.5 ? Math.sin(p * 2 * Math.PI) : 0; s.black = p >= 0.5 ? Math.sin((p - 0.5) * 2 * Math.PI) : 0 } break
      case 'bandeau-ouvre': s.banner = p; break
      case 'vs': s.vs = frame - (start - step.frames); s.banner = 1; break
      case 'portrait-noir-entre': s.face = lerp(step.from!, step.to!, p); break
      case 'portrait-entre': s.banner = 1; if (step.side === 'player') s.hero = lerp(step.from!, step.to!, p); else { s.face = lerp(step.from!, step.to!, p); s.colors = true; s.name = p === 1 } break
      case 'blanchit': s.white = p; break
      case 'deblanchit': s.white = 1 - p; break
      case 'portrait-en-couleurs-et-nom': s.colors = true; s.name = true; s.white = 1; break
      case 'gros-plan-visages':
      case 'gros-plan-visages-court': s.zoom = 1 + p; break
      case 'fondu-blanc': s.white = p; break
      case 'fondu-noir': s.black = p; break
      case 'pause': break
      default: effect.push({ op: step.op, p })
    }
  }
  return { state: s, effect }
}

const total = (t: G4Transition): number => t.steps.reduce((n, s) => n + s.frames, 0)

function nameImage(skin: DsSkin, text: string): HTMLCanvasElement {
  const font = skin.fonts.message
  const img = blank(textW(font, text) + 4, 18)
  write(img, font, text, 1, 1, { ink: '#f8f8f8', shadow: '#484848', paper: null })
  const c = document.createElement('canvas')
  c.width = img.width
  c.height = img.height
  c.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(img.rgba), img.width, img.height), 0, 0)
  return c
}

function silhouette(img: HTMLImageElement): HTMLCanvasElement {
  const c = document.createElement('canvas')
  c.width = img.width
  c.height = img.height
  const g = c.getContext('2d')!
  g.drawImage(img, 0, 0)
  g.globalCompositeOperation = 'source-atop'
  g.fillRect(0, 0, c.width, c.height)
  return c
}

export default function Gen4Transition({ transition: t, onDone }: { transition: G4Transition; onDone: () => void }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const skin = useRef<DsSkin | null | undefined>(undefined)
  skin.current = useDsSkin()
  useEffect(() => {
    let alive = true
    let raf = 0
    const cv = ref.current
    const g = cv?.getContext('2d')
    // un nombre entier de points de l'écran par pixel de console : la toile couvre la fenêtre et déborde au besoin
    const host = cv?.parentElement
    const dpr = window.devicePixelRatio || 1
    const cw = host?.clientWidth || 256
    const ch = host?.clientHeight || LINES
    const k = Math.max(1, Math.floor(Math.min((cw * dpr) / 256, (ch * dpr) / LINES) + 0.001))
    const W = Math.ceil((cw * dpr) / k)
    const H = Math.ceil((ch * dpr) / k)
    if (cv) {
      cv.width = W
      cv.height = H
      cv.style.width = `${(W * k) / dpr}px`
      cv.style.height = `${(H * k) / dpr}px`
    }
    const ox = Math.floor((W - 256) / 2) // l'écran de la console est centré
    const oy = Math.floor((H - LINES) / 2)
    const snap = snapshotMap(Math.round((W * 160) / H))
    const art: Art = {}
    const loaded = Promise.all(
      Object.entries(t.images).map(async ([k, at]) => {
        const img = new Image()
        img.src = at.src
        await img.decode().then(() => (art[k as keyof Art] = { img, at })).catch(() => undefined)
      })
    )
    void loaded.then(() => {
      if (!alive) return
      const shade = art.face ? silhouette(art.face.img) : null
      let label: HTMLCanvasElement | null = null
      const start = performance.now()
      const length = total(t)
      const tick = (): void => {
        if (!alive) return
        const frame = Math.floor((performance.now() - start) / MS)
        if (g) {
          const { state: s, effect } = stateAt(t, Math.min(frame, length))
          g.setTransform(1, 0, 0, 1, 0, 0)
          g.imageSmoothingEnabled = false
          g.clearRect(0, 0, W, H)
          if (snap) g.drawImage(snap, 0, 0, W, H)
          for (const e of effect) drawEffect(g, e.op, e.p, W, H, art.logo?.img)
          g.translate(W / 2, H / 2)
          g.scale(s.zoom, s.zoom)
          g.translate(-W / 2, -H / 2)
          const banner = art.banner
          if (banner && s.banner > 0) {
            g.save()
            g.beginPath()
            const vsBig = banner.at.w === 256 && banner.at.h === 192
            const cy = oy + (vsBig ? 66 : 92)
            g.rect(0, cy - LINES * s.banner, W, 2 * LINES * s.banner)
            g.clip()
            if (vsBig) for (let x = ox - 256 * Math.ceil(ox / 256); x < W; x += 256) g.drawImage(banner.img, x, oy)
            else for (let x = 0; x < W; x += banner.at.w) g.drawImage(banner.img, x, cy + banner.at.y)
            g.restore()
          }
          const pose = (a: Art[keyof Art], x: number, y: number, img?: CanvasImageSource): void => {
            if (a) g.drawImage(img ?? a.img, Math.round(ox + x + a.at.x), oy + y + a.at.y)
          }
          const champion = t.kind === 'champion'
          if (s.hero !== null) pose(art.hero, s.hero, 92)
          if (s.face !== null) pose(art.face, s.face, champion ? 66 : 92, s.colors ? undefined : (shade ?? undefined))
          if (s.vs >= 0 && art.vs) {
            const k = s.vs < 6 ? 2 - s.vs / 6 : 1
            const x = ox + (champion ? 72 : 128)
            const y = oy + (champion ? 74 : 96)
            g.drawImage(art.vs.img, x + art.vs.at.x * k, y + art.vs.at.y * k, art.vs.at.w * k, art.vs.at.h * k)
          }
          if (s.name && t.name && skin.current) {
            label ??= nameImage(skin.current, t.name)
            // fenêtre du nom : à gauche du portrait chez les Champions, sous le bandeau au Conseil 4
            g.drawImage(label, ox + (champion ? 121 : 167), oy + (champion ? 79 : 103))
          }
          g.setTransform(1, 0, 0, 1, 0, 0)
          for (const [alpha, color] of [[s.white, '#fff'], [s.black, '#000']] as const) {
            if (alpha <= 0) continue
            g.globalAlpha = Math.min(1, alpha)
            g.fillStyle = color
            g.fillRect(0, 0, W, H)
            g.globalAlpha = 1
          }
        }
        if (frame >= length + 4) onDone()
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
    <div className="pointer-events-none absolute inset-0 z-40 flex items-center justify-center overflow-hidden">
      <canvas ref={ref} width={256} height={LINES} className="max-w-none shrink-0" style={{ imageRendering: 'pixelated' }} />
    </div>
  )
}
