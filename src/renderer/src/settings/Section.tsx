// Petits éléments communs aux onglets des Paramètres.
import type { ReactNode } from 'react'

export const chip = (on: boolean): string =>
  `hud-btn rounded-xl px-3 py-1 text-sm ${on ? 'bg-[var(--accent)] text-slate-900' : 'bg-slate-700 text-slate-100 hover:bg-slate-600'}`

// Une carte de réglages : titre, petite explication, contenu.
export function Section({ title, help, children }: { title: string; help?: string; children: ReactNode }) {
  return (
    <section className="hud-panel rounded-xl border border-slate-700 bg-slate-800/50 p-4">
      <h3 className="set-h mb-1 text-sm font-semibold">{title}</h3>
      {help && <p className="mb-3 text-xs text-slate-400">{help}</p>}
      {!help && <div className="mb-2" />}
      {children}
    </section>
  )
}

export function Chips<T>({ options, value, onPick }: { options: [T, string][]; value: T; onPick: (v: T) => void }) {
  return (
    <div className="flex flex-wrap gap-2">
      {options.map(([v, label]) => (
        <button
          key={String(v)}
          type="button"
          tabIndex={-1}
          aria-pressed={v === value}
          className={chip(v === value)}
          onClick={(e) => {
            e.currentTarget.blur()
            onPick(v)
          }}
        >
          {label}
        </button>
      ))}
    </div>
  )
}

/** Ligne de réglage : nom et explication à gauche, choix à droite. */
export function Row({ label, help, children }: { label: string; help: string; children: ReactNode }) {
  return (
    <div className="flex items-center gap-3 border-t border-[var(--hud-dim)] py-2">
      <div className="w-[215px] shrink-0">
        <div className="font-semibold">{label}</div>
        <div className="text-xs text-slate-400">{help}</div>
      </div>
      {children}
    </div>
  )
}
