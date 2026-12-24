// Montre : la surface qu'on touche n'importe où (recherche d'objets, repères de la carte à déplacer).
import { useEffect, type Dispatch, type PointerEvent, type SetStateAction } from 'react'
import { WATCH_SURFACE, type WatchData, type WatchPoint, type WatchState, type WatchUi } from '@shared/sinnohWatch'
import { clampMark, markAt, marksOf, PING_END, searchPoint } from '@shared/sinnohWatchMap'
import { tr } from '@shared/lang/tr'
import { audio } from '../audio'

const PING_MS = 120

interface Props {
  app: 'dowsing' | 'map'
  scale: number // pixels de la page par pixel de la console
  state: WatchState
  ui: WatchUi
  setUi: Dispatch<SetStateAction<WatchUi>>
  setData: Dispatch<SetStateAction<WatchData>>
  reload: () => void
}

export default function SinnohWatchSurface({ app, scale, state, ui, setUi, setData, reload }: Props) {
  const { box, origin } = WATCH_SURFACE

  // l'onde avance toute seule puis s'efface
  const phase = ui.ping?.phase
  useEffect(() => {
    if (phase === undefined) return
    const id = window.setTimeout(() => setUi((u) => (u.ping ? { ...u, ping: phase >= PING_END ? null : { ...u.ping, phase: phase + 1 } } : u)), PING_MS)
    return () => window.clearTimeout(id)
  }, [phase, setUi])

  const point = (e: PointerEvent<HTMLButtonElement>): WatchPoint => {
    const r = e.currentTarget.getBoundingClientRect()
    return { x: origin.x + Math.floor((e.clientX - r.left) / scale), y: origin.y + Math.floor((e.clientY - r.top) / scale) }
  }
  const down = (e: PointerEvent<HTMLButtonElement>): void => {
    const p = point(e)
    if (app === 'dowsing') {
      const ping = searchPoint(p)
      if (!ping) return
      audio.se('select')
      reload() // la partie a pu changer depuis la dernière lecture
      setUi((u) => ({ ...u, ping }))
      return
    }
    const index = markAt(marksOf(state), p)
    if (index < 0) return
    e.currentTarget.setPointerCapture(e.pointerId)
    audio.se('select')
    setUi((u) => ({ ...u, held: { index, ...clampMark(p) } }))
  }
  const move = (e: PointerEvent<HTMLButtonElement>): void => {
    if (!ui.held) return
    const p = clampMark(point(e))
    setUi((u) => (u.held ? { ...u, held: { ...u.held, ...p } } : u))
  }
  const up = (e: PointerEvent<HTMLButtonElement>): void => {
    if (!ui.held) return
    const marks = marksOf(state)
    marks[ui.held.index] = clampMark(point(e))
    audio.se('select')
    setData((d) => ({ ...d, marks })) // tout de suite à l'écran
    void window.api.sinnohWatchMarks(marks).catch(() => {})
    setUi((u) => ({ ...u, held: null }))
  }

  const label = app === 'dowsing' ? tr('Chercher ici', 'Search here') : tr('Déplacer un repère', 'Move a marker')
  return (
    <button
      type="button"
      tabIndex={-1}
      aria-label={label}
      className="absolute cursor-pointer touch-none"
      style={{ left: box.x * scale, top: box.y * scale, width: box.w * scale, height: box.h * scale }}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={() => setUi((u) => ({ ...u, held: null }))}
      onClick={(e) => e.currentTarget.blur()}
    />
  )
}
