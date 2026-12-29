// Barres de vie : adversaires en haut à gauche, les nôtres en bas à droite, comme sur la console.
import { useEffect, useRef, useState } from 'react'
import type { Side7 } from '@shared/battle7Types'
import { tr } from '@shared/lang/tr'
import { statusChip } from './ui'
import { spotKey, type FieldView, type Spot } from './view'

/** le nombre affiché rejoint la valeur en même temps que la barre */
function useCount(value: number, ms: number): number {
  const [shown, setShown] = useState(value)
  const from = useRef(value)
  useEffect(() => {
    const start = performance.now()
    const begin = from.current
    let raf = requestAnimationFrame(function step(now) {
      const t = Math.min(1, (now - start) / ms)
      from.current = Math.round(begin + (value - begin) * t)
      setShown(from.current)
      if (t < 1) raf = requestAnimationFrame(step)
    })
    return () => cancelAnimationFrame(raf)
  }, [value, ms])
  return shown
}

function Bar({ spot, own, speed }: { spot: Spot; own: boolean; speed: number }): React.JSX.Element {
  const { mon } = spot
  const ms = 550 / speed
  const hp = useCount(mon.hp, ms)
  const part = mon.maxHp ? mon.hp / mon.maxHp : 0
  const color = part > 0.5 ? '#4ade80' : part > 0.2 ? '#facc15' : '#f87171'
  const chip = statusChip(mon.status)
  return (
    <div data-hp={mon.uid} data-value={mon.hp} className={`w-72 rounded-xl border-2 border-slate-600 bg-slate-900/90 px-3 py-1.5 shadow-xl ${spot.fainted ? 'opacity-40' : ''}`}>
      <div className="flex items-baseline gap-1.5">
        <span className="truncate text-base font-bold text-slate-50">{mon.name}</span>
        {mon.gender && <span className={mon.gender === 'M' ? 'text-sky-400' : 'text-pink-400'}>{mon.gender === 'M' ? '♂' : '♀'}</span>}
        {mon.shiny && <span className="text-amber-300">★</span>}
        <span className="ml-auto shrink-0 text-xs font-semibold text-slate-300">{tr('N.', 'Lv.')} {mon.level}</span>
      </div>
      <div className="mt-0.5 flex items-center gap-2">
        <span className="w-9 shrink-0 rounded px-1 text-center text-[11px] font-bold text-white" style={chip ? { background: chip.color } : { color: '#94a3b8' }}>
          {chip?.text ?? tr('PV', 'HP')}
        </span>
        <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-slate-700">
          <div className="h-full rounded-full" style={{ width: `${part * 100}%`, background: color, transition: `width ${ms}ms linear, background-color ${ms}ms` }} />
        </div>
      </div>
      {own && (
        <div className="text-right text-xs font-semibold tabular-nums text-slate-200">
          {hp} / {mon.maxHp}
        </div>
      )}
    </div>
  )
}

function Team({ view, side }: { view: FieldView; side: Side7 }): React.JSX.Element {
  return (
    <div className="flex gap-1">
      {view.teams[side].map((m) => (
        <span key={m.uid} title={m.name} className={`h-3 w-3 rounded-full border border-slate-900 ${m.hp <= 0 ? 'bg-slate-600' : m.status ? 'bg-amber-400' : 'bg-rose-500'}`} />
      ))}
    </div>
  )
}

const spotsOf = (view: FieldView, side: Side7): Spot[] => [0, 1].flatMap((pos) => view.spots[spotKey(side, pos)] ?? [])

/** barres d'un camp et pastilles de son équipe ; `data-cover` : la caméra évite cette zone */
export function SideBars({ view, side, speed }: { view: FieldView; side: Side7; speed: number }): React.JSX.Element | null {
  const spots = spotsOf(view, side)
  if (!view.teams[side].length) return null
  const own = side === 'p1'
  const team = <Team view={view} side={side} />
  return (
    <div data-cover className={`flex flex-col gap-1.5 ${own ? 'items-end' : 'items-start'}`}>
      {own && team}
      {spots.map((s) => (
        <Bar key={s.mon.uid} spot={s} own={own} speed={speed} />
      ))}
      {!own && team}
    </div>
  )
}

export function FieldChip({ view }: { view: FieldView }): React.JSX.Element | null {
  const info = [view.weather, ...view.fields].filter(Boolean)
  return info.length ? <div className="self-start rounded-lg bg-slate-900/75 px-2 py-1 text-xs text-slate-200">{info.join(' · ')}</div> : null
}
