// Montre : la surface tactile et l'horloge des applis en plus (compteur, pièce, bloc-notes...).
import { useEffect, useRef, type Dispatch, type PointerEvent, type SetStateAction } from 'react'
import { WATCH_SURFACE, type WatchApp } from '@shared/sinnohWatch'
import { watchTick, watchTouch, type TouchPhase, type WatchMore, type WatchPrefs, type WatchStep } from '@shared/sinnohWatchAppState'
import { tr } from '@shared/lang/tr'
import { audio } from '../audio'

const TICK_MS = 1000 / 30

interface Props {
  app: WatchApp
  scale: number // pixels de la page par pixel de la console
  more: WatchMore
  setMore: Dispatch<SetStateAction<WatchMore>>
  prefs: WatchPrefs
  save: (patch: WatchPrefs) => void
}

export default function SinnohWatchAppSurface({ app, scale, more, setMore, prefs, save }: Props) {
  const { box, origin } = WATCH_SURFACE
  // l'état le plus récent : deux évènements peuvent arriver avant le prochain rendu
  const now = useRef(more)
  now.current = more
  const held = useRef(false)

  const apply = (step: WatchStep): void => {
    if (step.more !== now.current) {
      now.current = step.more
      setMore(step.more)
    }
    if (step.se) void audio.playSe(step.se)
    if (step.prefs) save(step.prefs)
  }
  const applyRef = useRef(apply)
  applyRef.current = apply

  useEffect(() => {
    const id = window.setInterval(() => applyRef.current(watchTick(app, now.current, Date.now())), TICK_MS)
    return () => window.clearInterval(id)
  }, [app])

  const touch = (e: PointerEvent<HTMLButtonElement>, phase: TouchPhase): void => {
    const r = e.currentTarget.getBoundingClientRect()
    const p = { x: origin.x + Math.floor((e.clientX - r.left) / scale), y: origin.y + Math.floor((e.clientY - r.top) / scale) }
    apply(watchTouch(app, now.current, prefs, p, phase, Date.now()))
  }
  const release = (e: PointerEvent<HTMLButtonElement>): void => {
    if (!held.current) return
    held.current = false
    touch(e, 'up')
  }

  const label = tr('Toucher l’écran de la montre', 'Touch the watch screen')
  return (
    <button
      type="button"
      tabIndex={-1}
      aria-label={label}
      className="absolute cursor-pointer touch-none"
      style={{ left: box.x * scale, top: box.y * scale, width: box.w * scale, height: box.h * scale }}
      onPointerDown={(e) => {
        held.current = true
        e.currentTarget.setPointerCapture(e.pointerId)
        touch(e, 'down')
      }}
      onPointerMove={(e) => held.current && touch(e, 'move')}
      onPointerUp={release}
      onPointerCancel={release}
      onClick={(e) => e.currentTarget.blur()}
    />
  )
}
