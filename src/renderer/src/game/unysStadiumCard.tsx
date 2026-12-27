// Le grand écran du stade, en haut de la vue : visage, classe et nom du joueur et de son adversaire. Le texte de
// l'arène reste dans la boîte de dialogue. Il s'éteint quand le script le demande, ou de lui-même.
import { useEffect, useRef, useSyncExternalStore } from 'react'
import { write } from '@shared/dsImg'
import { drawStadium, STADIUM_HEIGHT, type StadiumData } from '@shared/unysStadiumScreen'
import { useUnysKit } from './unysKit'

interface State { data: StadiumData; mode: number } // 0 les deux, 1 le joueur, 2 l'adversaire
let state: State | null = null
let timer: ReturnType<typeof setTimeout> | undefined
const listeners = new Set<() => void>()
const set = (next: State | null): void => {
  state = next
  clearTimeout(timer)
  if (next) timer = setTimeout(() => set(null), LASTS)
  listeners.forEach((f) => f())
}
const LASTS = 90000 // un script coupé ne doit pas laisser l'écran allumé
const OFF = 3

/** Allume l'écran (mode 0 à 2) ou l'éteint (3). Sans images, l'arène se joue comme avant. */
export async function unysStadium(mode: number, cls: number, name: string): Promise<number> {
  if (mode >= OFF) return (set(null), 0)
  const data = (await window.api.unysField(0, 0, null, ['stade', String(cls), name]).catch(() => null)) as StadiumData | null
  set(data && { data, mode })
  return 0
}

export function UnysStadiumCard(): React.ReactElement | null {
  const now = useSyncExternalStore((l) => (listeners.add(l), () => void listeners.delete(l)), () => state)
  const kit = useUnysKit()
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const g = ref.current?.getContext('2d')
    if (!g || !now) return
    const out = drawStadium(now.data, now.mode, kit && ((img, t, x, y) => write(img, kit.font, t, x, y, kit.art.light)))
    ref.current!.width = out.width
    g.putImageData(new ImageData(new Uint8ClampedArray(out.rgba), out.width, out.height), 0, 0)
  }, [now, kit])
  if (!now) return null
  return (
    <div className="pointer-events-none absolute inset-x-0 top-0 z-[9] flex justify-center">
      <canvas ref={ref} width={256} height={STADIUM_HEIGHT} style={{ width: '80%', imageRendering: 'pixelated' }} />
    </div>
  )
}
