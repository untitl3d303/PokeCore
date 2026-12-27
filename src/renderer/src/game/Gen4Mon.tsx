import { useEffect, useRef } from 'react'
import { G4_OPEN_FRAMES, G4_SHADOW_DROP, G4_SLIDE_FRAMES, G4_SLIDE_PX, G4_TICK_MS, type G4MonSide } from '@shared/gen4Scene'

// Créature de la scène DS : image de 80x80, son ombre au sol, et l'animation d'entrée de la ROM (2 images).
// `enter` : 'slide' = arrive avec sa plateforme (sauvage), 'ball' = sort de la Ball ; null = le décor n'est pas prêt.
export type G4Enter = 'slide' | 'ball' | 'shown' | null

interface Props {
  art: G4MonSide
  enter: G4Enter
  override?: string // image recoloriée par une animation d'attaque
  down?: number // pixels de la console à descendre (leurre : sans le décalage de l'espèce)
  alt: string
}

const SIZE = 80
const GROW = 6 // tours pour sortir de la balle

const load = (src: string): HTMLImageElement => {
  const img = new Image()
  img.src = src
  return img
}

export default function Gen4Mon({ art, enter, override, down = 0, alt }: Props) {
  const box = useRef<HTMLDivElement>(null)
  const body = useRef<HTMLCanvasElement>(null)
  const images = useRef<HTMLImageElement[]>([])
  const state = useRef<{ step: number | null; over?: HTMLImageElement }>({ step: null })
  const played = useRef<string | null>(null)

  // dessine l'image de l'étape en cours (ou la première image au repos), teinte comprise
  const paint = (): void => {
    const g = body.current?.getContext('2d')
    if (!g) return
    const step = state.current.step === null ? null : art.anim[state.current.step]
    const img = state.current.over ?? images.current[step?.frame ?? 0]
    if (!img?.complete || !img.naturalWidth) return
    g.globalCompositeOperation = 'source-over'
    g.globalAlpha = 1
    g.clearRect(0, 0, SIZE, SIZE)
    g.drawImage(img, 0, 0, SIZE, SIZE)
    if (step?.tint) {
      g.globalCompositeOperation = 'source-atop'
      g.globalAlpha = step.tint.amount
      g.fillStyle = step.tint.color
      g.fillRect(0, 0, SIZE, SIZE)
    }
  }

  useEffect(() => {
    images.current = art.frames.map(load)
    for (const img of images.current) img.onload = paint
    paint()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [art])

  useEffect(() => {
    if (!override) {
      state.current.over = undefined
      paint()
      return
    }
    const img = load(override)
    img.onload = () => {
      state.current.over = img
      paint()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [override])

  useEffect(() => {
    const el = body.current
    const holder = box.current
    if (!el || !holder || enter === null || played.current === art.frames[0]) return
    played.current = art.frames[0]
    // 'shown' : la sortie de Ball vient d'être jouée par l'animation de Platine, il reste l'animation d'entrée
    const wait = enter === 'slide' ? G4_SLIDE_FRAMES : enter === 'shown' ? 0 : GROW
    // à la glissade, la plateforme attend que l'écran s'ouvre
    const hold = enter === 'slide' ? G4_OPEN_FRAMES : 0
    const arrive =
      enter === 'shown'
        ? null
        : enter === 'slide'
        ? holder.animate([{ transform: `translateX(${(-G4_SLIDE_PX / SIZE) * 100}%)` }, { transform: 'none' }], { duration: wait * G4_TICK_MS, delay: hold * G4_TICK_MS, fill: 'backwards' })
        : holder.animate([{ transform: 'scale(0)' }, { transform: 'scale(1)' }], { duration: wait * G4_TICK_MS })
    let raf = 0
    const start = performance.now() + (hold + wait) * G4_TICK_MS
    const tick = (now: number): void => {
      const at = Math.floor((now - start) / G4_TICK_MS)
      if (at >= art.anim.length) {
        state.current.step = null
        el.style.transform = ''
        el.style.visibility = ''
        paint()
        return
      }
      const s = art.anim[at]
      if (s) {
        state.current.step = at
        const pct = (v: number): string => `${(v / SIZE) * 100}%`
        el.style.transformOrigin = `${pct(SIZE / 2 + s.pivotX)} ${pct(SIZE / 2 + s.pivotY)}`
        el.style.transform = `translate(${pct(s.x)}, ${pct(s.y)}) rotate(${s.rotation}deg) scale(${s.scaleX * (s.flipX ? -1 : 1)}, ${s.scaleY * (s.flipY ? -1 : 1)})`
        el.style.visibility = s.visible ? '' : 'hidden'
        paint()
      }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(raf)
      arrive?.cancel()
      played.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enter === null, art.frames[0]])

  return (
    <div ref={box} className="absolute inset-0">
      {art.shadow && (
        <img
          src={art.shadow.src}
          alt=""
          draggable={false}
          className="absolute max-w-none"
          style={{
            left: `${((SIZE / 2 + art.shadow.dx - 32) / SIZE) * 100}%`,
            top: `${((SIZE / 2 - art.dy + G4_SHADOW_DROP - 8) / SIZE) * 100}%`,
            width: `${(64 / SIZE) * 100}%`,
            imageRendering: 'pixelated'
          }}
        />
      )}
      <canvas ref={body} width={SIZE} height={SIZE} role="img" aria-label={alt} className="absolute left-0 h-full w-full" style={{ imageRendering: 'pixelated', top: `${(down / SIZE) * 100}%` }} />
    </div>
  )
}
