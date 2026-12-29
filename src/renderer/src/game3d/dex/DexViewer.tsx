// Le {#Mon} en 3D dans la fiche : tourner et zoomer à la souris, choisir le mouvement.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { DexAssets7 } from '@shared/n3ds/dex'
import { tr } from '@shared/lang/tr'
import { Scene3D } from '../Scene3D'
import type { Scene3DEngine } from '../engine'
import type { Quality, Vec3 } from '../types'
import { motionChoices } from './dexUi'
import { extremePoints, frame } from './dexFrame'

const BACKGROUND: [Vec3, Vec3] = [[0.17, 0.19, 0.25], [0.04, 0.045, 0.06]]

export default function DexViewer({ assets, quality }: { assets: DexAssets7 | null; quality: Quality }): React.JSX.Element {
  const engine = useRef<Scene3DEngine | null>(null)
  const drag = useRef<{ x: number; y: number } | null>(null)
  const box = useRef<HTMLDivElement>(null)
  const [slot, setSlot] = useState(0)
  const mons = useMemo(() => (assets ? [{ id: 'dex', assets, yaw: 0 }] : []), [assets])
  /** zoom choisi à la molette, par-dessus le cadrage automatique */
  const closer = useRef(1)
  const snap = useRef(true)
  const reset = useCallback((): void => {
    closer.current = 1
    snap.current = true
    const scene = engine.current
    if (!scene) return
    scene.camera.yaw = 0.35
    scene.camera.pitch = 0.12
  }, [])
  // à chaque image : la caméra va vers le cadrage du mouvement en cours (calculé une fois par mouvement)
  const points = useRef(new Map<number, Vec3[]>())
  const follow = useRef<(seconds: number) => void>(() => {})
  follow.current = (seconds) => {
    const scene = engine.current
    const mon = scene?.mon('dex')
    if (!scene || !mon || !assets) return
    const current = Math.max(0, mon.animator.slot)
    let p = points.current.get(current)
    if (!p) points.current.set(current, (p = extremePoints(assets.model, assets.motions, current)))
    const c = scene.camera
    const aspect = (scene.canvas.clientWidth || 1) / (scene.canvas.clientHeight || 1)
    const to = frame(p, c.yaw, c.pitch, c.fov, aspect)
    const k = snap.current ? 1 : 1 - Math.exp(-seconds * 8)
    snap.current = false
    c.target = [0, 1, 2].map((i) => c.target[i] + (to.target[i] - c.target[i]) * k) as Vec3
    c.distance += (to.distance * closer.current - c.distance) * k
  }
  // nouveau modèle : cadrage et attente (l'effet de Scene3D, enfant, est déjà passé)
  useEffect(() => {
    setSlot(0)
    points.current = new Map()
    reset()
  }, [mons, reset])
  const zoom = useCallback((factor: number): void => {
    closer.current = Math.min(4, Math.max(0.25, closer.current * factor))
  }, [])
  useEffect(() => {
    const el = box.current!
    const wheel = (e: WheelEvent): void => {
      e.preventDefault()
      zoom(Math.exp(e.deltaY * 0.001))
    }
    el.addEventListener('wheel', wheel, { passive: false })
    return () => el.removeEventListener('wheel', wheel)
  }, [zoom])
  const turn = (dx: number, dy: number): void => {
    const c = engine.current?.camera
    if (!c) return
    c.yaw -= dx * 0.01
    c.pitch = Math.min(1.3, Math.max(-0.4, c.pitch + dy * 0.01))
  }
  const play = (next: number): void => {
    setSlot(next)
    engine.current?.mon('dex')?.play(next, next === 0 ? { fade: 0.2 } : { loop: false, then: 0 })
  }
  const button = 'rounded-full px-3 py-0.5 text-xs'
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      <div
        ref={box}
        data-dex3d
        className="relative min-h-0 flex-1 cursor-grab touch-none overflow-hidden rounded-2xl border border-slate-800 active:cursor-grabbing"
        onPointerDown={(e) => {
          drag.current = { x: e.clientX, y: e.clientY }
          e.currentTarget.setPointerCapture(e.pointerId)
        }}
        onPointerMove={(e) => {
          if (!drag.current) return
          turn(e.clientX - drag.current.x, e.clientY - drag.current.y)
          drag.current = { x: e.clientX, y: e.clientY }
        }}
        onPointerUp={() => (drag.current = null)}
        onPointerCancel={() => (drag.current = null)}
        onDoubleClick={reset}
      >
        <Scene3D mons={mons} quality={quality} background={BACKGROUND} onReady={(s) => {
          engine.current = s
          s.onFrame = (seconds) => follow.current(seconds)
          reset()
        }} />
        {!assets && <div className="absolute inset-0 flex items-center justify-center text-sm text-slate-400">{tr('Lecture du modèle…', 'Reading the model…')}</div>}
        <div className="pointer-events-none absolute bottom-1 left-2 text-[11px] text-slate-500">
          {tr('Glisser : tourner · molette : zoomer · double clic : recadrer', 'Drag: turn · wheel: zoom · double click: reset')}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-1">
        {motionChoices().filter((m) => assets?.motions[m.slot]).map((m) => (
          <button key={m.slot} type="button" tabIndex={-1} aria-pressed={slot === m.slot} onClick={() => play(m.slot)} className={`${button} ${slot === m.slot ? 'bg-[var(--accent)] text-slate-950' : 'bg-slate-800 hover:bg-slate-700'}`}>
            {m.name}
          </button>
        ))}
        <span className="ml-auto flex gap-1">
          {([['◄', () => turn(30, 0)], ['►', () => turn(-30, 0)], ['+', () => zoom(0.85)], ['−', () => zoom(1.18)]] as const).map(([label, run]) => (
            <button key={label} type="button" tabIndex={-1} onClick={run} className={`${button} bg-slate-800 hover:bg-slate-700`}>
              {label}
            </button>
          ))}
        </span>
      </div>
    </div>
  )
}
