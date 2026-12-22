import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { G4_BG, G4_SCENE, G4_SLIDE_FRAMES, type G4Image, type G4SceneData, type G4SceneQuery, type G4Trainer } from '@shared/gen4Scene'

// Scène d'un combat de Sinnoh : fond, plateformes qui glissent et dresseurs animés, à leurs places DS.

const MS = 1000 / 60
const OPEN_FRAMES = 28
const SCROLL_FRAMES = 33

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

function Platform({ image, from, started }: { image: G4Image; from: number; started: boolean }) {
  return (
    <img
      src={image.src}
      alt=""
      draggable={false}
      className="absolute max-w-none"
      style={{
        left: pctX(image.x + (started ? 0 : from)),
        top: pctY(image.y),
        width: pctX(image.w),
        transition: started ? `left ${G4_SLIDE_FRAMES * MS}ms linear` : 'none',
        imageRendering: 'pixelated'
      }}
    />
  )
}

/** Fond (il défile à l'entrée), plateformes et ouverture depuis le noir. `pad` : marge de l'écran large, en pixels DS. */
export function Gen4Ground({ scene, started, pad }: { scene: G4SceneData; started: boolean; pad: number }) {
  const bg = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)
  useEffect(() => {
    if (!started) return
    bg.current?.animate([{ transform: `translateX(${pctX(-132)})` }, { transform: 'none' }], { duration: SCROLL_FRAMES * MS })
    setOpen(true)
  }, [started])
  const wide = G4_SCENE.w + 2 * pad
  return (
    <>
      <div ref={bg} className="pointer-events-none absolute inset-0">
        {[-1, 0, 1].map((k) => (
          <img key={k} src={scene.bg} alt="" draggable={false} className="absolute top-0 max-w-none" style={{ left: pctX(k * G4_BG.w), width: pctX(G4_BG.w), imageRendering: 'pixelated' }} />
        ))}
      </div>
      <Platform image={scene.platforms.enemy} from={-272} started={started} />
      <Platform image={scene.platforms.player} from={272} started={started} />
      {[0, 1].map((half) => (
        <div
          key={half}
          className="pointer-events-none absolute z-30 h-1/2 bg-black"
          style={{ left: pctX(-pad), width: pctX(wide), [half ? 'bottom' : 'top']: 0, transform: open ? 'scaleY(0)' : 'none', transformOrigin: half ? 'bottom' : 'top', transition: `transform ${OPEN_FRAMES * MS}ms linear` } as CSSProperties}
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
  hidden?: boolean
}

export function Gen4Trainer({ trainer, x, y, play, moveMs, hidden }: TrainerProps) {
  const [frame, setFrame] = useState<{ pose: number; x: number; y: number }>({ pose: trainer.sequences[0]?.frames[0]?.pose ?? 0, x: 0, y: 0 })
  useEffect(() => {
    const seq = trainer.sequences[1] ?? trainer.sequences[0]
    if (!play || !seq) return
    const timers: ReturnType<typeof setTimeout>[] = []
    let at = 0
    for (const f of seq.frames) {
      timers.push(setTimeout(() => setFrame({ pose: f.pose, x: f.x, y: f.y }), at * MS))
      at += f.duration
    }
    return () => timers.forEach(clearTimeout)
  }, [play, trainer])
  return (
    <img
      src={trainer.poses[frame.pose]}
      alt=""
      draggable={false}
      className="absolute max-w-none"
      style={{
        left: pctX(x + frame.x - 64),
        top: pctY(y + frame.y - 64),
        width: pctX(128),
        transition: moveMs ? `left ${moveMs}ms linear, opacity 120ms linear ${moveMs}ms` : 'none',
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
