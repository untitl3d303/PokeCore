import { useEffect, useRef, useState, type CSSProperties, useLayoutEffect } from 'react'
import { G4_BG, G4_CELL_MS, G4_OPEN_FRAMES, G4_SCENE, G4_SCROLL_FRAMES, G4_SLIDE_FRAMES, G4_SLIDE_PX, G4_TICK_MS, type G4Image, type G4SceneData, type G4SceneQuery, type G4Trainer } from '@shared/gen4Scene'

// Scène d'un combat de Sinnoh : fond, plateformes qui glissent et dresseurs animés, à leurs places DS.


const images = (s: G4SceneData): string[] => [
  s.bg,
  s.platforms.player.src,
  s.platforms.enemy.src,
  ...[...s.foes, s.back, s.partner].flatMap((t) => t?.poses ?? [])
]

const decoded = (src: string): Promise<unknown> => {
  const img = new Image()
  img.src = src
  return img.decode().catch(() => undefined)
}

/** undefined = lecture en cours ; null = pas de scène DS (autre région, ROM Platine absente). Images décodées. */
export function useGen4Scene(on: boolean, query: G4SceneQuery | null): G4SceneData | null | undefined {
  const [scene, setScene] = useState<G4SceneData | null | undefined>(undefined)
  const key = query ? JSON.stringify(query) : null
  useEffect(() => {
    if (!on || !key) return
    let alive = true
    void Promise.resolve(window.api.getGen4Scene?.(JSON.parse(key) as G4SceneQuery) ?? null)
      .then(async (s) => {
        if (s) await Promise.all(images(s).map(decoded))
        if (alive) setScene(s)
      })
      .catch(() => alive && setScene(null))
    return () => {
      alive = false
    }
  }, [on, key])
  return on ? scene : null
}

const pctX = (v: number): string => `${(v / G4_SCENE.w) * 100}%`
const pctY = (v: number): string => `${(v / G4_SCENE.h) * 100}%`

// Arrivée depuis un côté, une fois l'écran ouvert. Jouée par l'élément lui-même : une transition CSS serait sautée quand
// le décor et le départ tombent dans le même affichage (plateformes déjà posées, créature qui arrive seule).
function useSlideIn(started: boolean, from: number, width: number): React.RefObject<HTMLImageElement | null> {
  const ref = useRef<HTMLImageElement>(null)
  useLayoutEffect(() => {
    if (!started || !from) return
    const a = ref.current?.animate([{ transform: `translateX(${(from / width) * 100}%)` }, { transform: 'none' }], { duration: G4_SLIDE_FRAMES * G4_TICK_MS, delay: G4_OPEN_FRAMES * G4_TICK_MS, fill: 'backwards' })
    return () => a?.cancel()
    // une seule fois par combat
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [started])
  return ref
}

function Platform({ image, from, started }: { image: G4Image; from: number; started: boolean }) {
  const ref = useSlideIn(started, from, image.w)
  return (
    <img
      ref={ref}
      src={image.src}
      alt=""
      draggable={false}
      className="absolute max-w-none"
      style={{
        left: pctX(image.x),
        top: pctY(image.y),
        width: pctX(image.w),
        imageRendering: 'pixelated'
      }}
    />
  )
}

/** Fond (il défile à l'entrée), plateformes et ouverture depuis le noir. `pad` : marge de l'écran large, en pixels DS. */
export function Gen4Ground({ scene, started, pad }: { scene: G4SceneData; started: boolean; pad: number }) {
  const bg = useRef<HTMLDivElement>(null)
  const halves = useRef<(HTMLDivElement | null)[]>([])
  useLayoutEffect(() => {
    if (!started) return
    bg.current?.animate([{ transform: `translateX(${pctX(-132)})` }, { transform: 'none' }], { duration: G4_SCROLL_FRAMES * G4_TICK_MS, delay: G4_OPEN_FRAMES * G4_TICK_MS, fill: 'backwards' })
    for (const el of halves.current) el?.animate([{ transform: 'none' }, { transform: 'scaleY(0)' }], { duration: G4_OPEN_FRAMES * G4_TICK_MS })
  }, [started])
  const wide = G4_SCENE.w + 2 * pad
  return (
    <>
      <div ref={bg} className="pointer-events-none absolute inset-0">
        {[-1, 0, 1].map((k) => (
          <img key={k} src={scene.bg} alt="" draggable={false} className="absolute top-0 max-w-none" style={{ left: pctX(k * G4_BG.w), width: pctX(G4_BG.w), imageRendering: 'pixelated' }} />
        ))}
      </div>
      <Platform image={scene.platforms.enemy} from={-G4_SLIDE_PX} started={started} />
      <Platform image={scene.platforms.player} from={G4_SLIDE_PX} started={started} />
      {[0, 1].map((half) => (
        <div
          key={half}
          ref={(el) => void (halves.current[half] = el)}
          className="pointer-events-none absolute z-30 h-1/2 bg-black"
          style={{ left: pctX(-pad), width: pctX(wide), [half ? 'bottom' : 'top']: 0, transform: started ? 'scaleY(0)' : 'none', transformOrigin: half ? 'bottom' : 'top' } as CSSProperties}
        />
      ))}
    </>
  )
}

interface TrainerProps {
  trainer: G4Trainer
  x: number // centre, en pixels de la scène
  y: number
  play: boolean // joue la séquence 1 (entrée de face, lancer de dos), une fois
  moveMs: number // durée du prochain déplacement (0 = immédiat)
  delayMs?: number // attente avant de partir
  hidden?: boolean
  started: boolean // l'écran s'ouvre : le dresseur arrive avec sa plateforme
  from: number // d'où il arrive, en pixels de la scène
}

export function Gen4Trainer({ trainer, x, y, play, moveMs, delayMs = 0, hidden, started, from }: TrainerProps) {
  const slide = useSlideIn(started, from, 128)
  const [frame, setFrame] = useState<{ pose: number; x: number; y: number }>({ pose: trainer.sequences[0]?.frames[0]?.pose ?? 0, x: 0, y: 0 })
  useEffect(() => {
    const seq = trainer.sequences[1] ?? trainer.sequences[0]
    if (!play || !seq) return
    const timers: ReturnType<typeof setTimeout>[] = []
    let at = 0
    for (const f of seq.frames) {
      timers.push(setTimeout(() => setFrame({ pose: f.pose, x: f.x, y: f.y }), at * G4_CELL_MS))
      at += f.duration
    }
    return () => timers.forEach(clearTimeout)
  }, [play, trainer])
  return (
    <img
      ref={slide}
      src={trainer.poses[frame.pose]}
      alt=""
      draggable={false}
      className="absolute max-w-none"
      style={{
        left: pctX(x + frame.x - 64),
        top: pctY(y + frame.y - 64),
        width: pctX(128),
        transition: moveMs ? `left ${moveMs}ms linear ${delayMs}ms, opacity 120ms linear ${delayMs + moveMs}ms` : 'none',
        opacity: hidden ? 0 : 1,
        imageRendering: 'pixelated'
      }}
    />
  )
}

// Au-dessus de la scène, quand la fenêtre est un peu plus haute qu'elle : la première ligne du décor est prolongée.
export function Gen4Sky({ src, width, left, period }: { src: string; width: number; left: number; period: number }) {
  const [row, setRow] = useState<string | null>(null)
  useEffect(() => {
    let alive = true
    const img = new Image()
    img.onload = () => {
      const c = document.createElement('canvas')
      c.width = img.width
      c.height = 1
      c.getContext('2d')!.drawImage(img, 0, 0, img.width, 1, 0, 0, img.width, 1)
      if (alive) setRow(c.toDataURL())
    }
    img.src = src
    return () => {
      alive = false
    }
  }, [src])
  if (!row) return null
  const style: CSSProperties = { left, width, backgroundImage: `url(${row})`, backgroundSize: `${period}px 100%`, backgroundPositionX: -left, imageRendering: 'pixelated' }
  return <div className="pointer-events-none absolute bottom-full h-screen" style={style} />
}
