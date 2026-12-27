// Le tableau des matchs du tournoi, plein cadre : les deux colonnes de plaques glissent à leur place, puis une touche
// ou un clic le referme (il se ferme aussi de lui-même). Les images viennent de la ROM (main/nds/gen5/gen5StadiumBoard,
// et gen5AwardScreen pour le résultat de la Trial House, montré par le même cadre).
import { useEffect, useRef, useSyncExternalStore } from 'react'
import type { Img } from '@shared/dsImg'
import type { BoardData } from '@shared/unysStadiumStage'

const LASTS = 12000
const SLIDE_MS = 300 // neuf images du jeu
const SLIDE = 72
const KEYS = ['Enter', ' ', 'Escape', 'z', 'x', 'w']

let state: { data: BoardData; close: () => void } | null = null
const listeners = new Set<() => void>()
const set = (next: typeof state): void => {
  state = next
  listeners.forEach((f) => f())
}

/** `args` : [tours joués, histoire, gagnés, résultats, ...huit places]. Rend la main à la fermeture. */
export async function unysStadiumBoard(args: number[]): Promise<number> {
  const [played, story, won, results, ...seats] = args
  return show('tableau', [story, played, won, results, ...seats])
}

/** Résultat de la Trial House : [duo, note, niveau, ...espèces] ; 1 une fois l'écran refermé, 0 sans écran. */
export const unysAwardScreen = (args: number[]): Promise<number> => show('resultat', args, 1)

async function show(kind: string, args: number[], answer = 0): Promise<number> {
  const data = (await window.api.unysField(0, 0, null, [kind, ...args.map(String)]).catch(() => null)) as BoardData | null
  if (!data) return 0
  state?.close()
  return new Promise((resolve) => {
    const close = (): void => {
      clearTimeout(timer)
      set(null)
      resolve(answer)
    }
    const timer = setTimeout(close, LASTS)
    set({ data, close })
  })
}

const picture = (i: Img): HTMLCanvasElement => {
  const c = document.createElement('canvas')
  c.width = i.width
  c.height = i.height
  c.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(i.rgba), i.width, i.height), 0, 0)
  return c
}

export function UnysStadiumBoard(): React.ReactElement | null {
  const now = useSyncExternalStore((l) => (listeners.add(l), () => void listeners.delete(l)), () => state)
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const g = ref.current?.getContext('2d')
    if (!g || !now) return
    const [base, left, right, top] = [now.data.base, now.data.left, now.data.right, now.data.top].map(picture)
    const start = performance.now()
    let frame = 0
    const draw = (): void => {
      const t = Math.min(1, (performance.now() - start) / SLIDE_MS)
      g.drawImage(base, 0, 0)
      g.drawImage(left, Math.round((t - 1) * SLIDE), 0)
      g.drawImage(right, Math.round((1 - t) * SLIDE), 0)
      g.drawImage(top, 0, 0)
      if (t < 1) frame = requestAnimationFrame(draw)
    }
    draw()
    const key = (e: KeyboardEvent): void => {
      if (!KEYS.includes(e.key) || e.repeat || performance.now() - start < SLIDE_MS) return
      e.preventDefault()
      e.stopImmediatePropagation()
      now.close()
    }
    window.addEventListener('keydown', key, true)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('keydown', key, true)
    }
  }, [now])
  if (!now) return null
  return (
    <div className="absolute inset-0 z-[10] flex items-center justify-center bg-black" onClick={now.close}>
      <canvas ref={ref} width={256} height={192} className="h-full max-w-full object-contain" style={{ imageRendering: 'pixelated' }} />
    </div>
  )
}
