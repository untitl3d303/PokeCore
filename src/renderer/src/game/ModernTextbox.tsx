import { useSyncExternalStore } from 'react'
import { effectLabel } from '@shared/battle'
import { getDisplay, subscribeDisplay } from '../settings/displayStore'
import HudTextbox from './HudTextbox'
import type { GbaMenuItem } from './GbaTextbox'

// Boîte de texte du combat en style moderne, aux mêmes emplacements que celle du jeu (bande de 240x48 sous la scène) :
// layout 0 = message sur toute la largeur, 1 = message à gauche + menu 2x2 à droite, 2 = attaques 2x2 + détail à droite.
// Même style que l'écran Équipe : cartes plates arrondies, bordure de 2 px, fond teinté par le type, police de l'application.
export interface ModernItem extends GbaMenuItem {
  color?: string // couleur du type (attaques)
  type?: string // nom du type en français (attaques)
  mult?: number // efficacité contre l'adversaire (attaques offensives)
  pp?: [number, number]
}

interface Props {
  layout: 0 | 1 | 2
  lines: string[]
  items?: ModernItem[]
  cursor?: number
  onHover?: (i: number) => void
}

// tailles de texte : suivent la largeur de la bande, sans devenir minuscules ni énormes
const BIG = 'clamp(13px, 2.2cqw, 24px)'
const SMALL = 'clamp(11px, 1.6cqw, 17px)'

function multText(m: number): string {
  return '×' + (m === 0.5 ? '½' : m === 0.25 ? '¼' : String(m))
}

function multClass(m: number): string {
  if (m === 0) return 'bg-slate-700 text-slate-300'
  if (m < 1) return 'bg-red-700/80 text-white'
  if (m === 1) return 'bg-slate-600 text-white'
  return 'bg-green-700 text-white'
}

function Badge({ color, children, className = '' }: { color?: string; children: React.ReactNode; className?: string }) {
  return (
    <span
      className={`rounded-full px-2 py-0.5 font-semibold text-white ${className}`}
      style={{ fontSize: SMALL, backgroundColor: color, textShadow: color ? '0 1px 2px rgba(0,0,0,.6)' : undefined }}
    >
      {children}
    </span>
  )
}

// Style HUD par défaut ; l'ancien (cartes arrondies) reste en option « Z-A ».
export default function ModernTextbox(p: Props) {
  const za = useSyncExternalStore(subscribeDisplay, () => getDisplay().boxStyle === 'za')
  return za ? <ZaTextbox {...p} /> : <HudTextbox {...p} />
}

function ZaTextbox({ layout, lines, items, cursor = 0, onHover }: Props) {
  return (
    <div className="h-full w-full bg-slate-950" style={{ containerType: 'inline-size' }}>
      <div className="flex h-full gap-2 p-2">
        {layout !== 2 && (
          <div
            className="overflow-hidden whitespace-pre-line rounded-xl border-2 border-slate-700 bg-slate-800 px-4 py-3 text-slate-100"
            style={{ flex: layout === 0 ? 1 : '0 0 49%', fontSize: BIG, lineHeight: 1.4 }}
          >
            {lines.slice(-2).join('\n')}
          </div>
        )}
        {layout !== 0 && items && (
          <div className="grid flex-1 grid-cols-2 grid-rows-2 gap-2">
            {items.slice(0, 4).map((it, i) => {
              const on = i === cursor && !it.disabled
              const c = it.color
              return (
                <button
                  key={i}
                  type="button"
                  tabIndex={-1}
                  disabled={it.disabled}
                  title={it.mult !== undefined ? effectLabel(it.mult) : undefined}
                  className={`flex min-w-0 flex-col justify-center gap-0.5 rounded-xl border-2 px-3 py-1 text-left text-slate-100 disabled:opacity-40 ${
                    c ? '' : on ? 'border-[var(--accent)] bg-slate-700' : 'border-slate-700 bg-slate-800 hover:bg-slate-700'
                  }`}
                  style={c ? { borderColor: on ? c : `${c}99`, background: on ? `linear-gradient(90deg, ${c}cc, ${c}88)` : `linear-gradient(90deg, ${c}88, ${c}55)`, boxShadow: on ? `0 0 0 2px ${c}55` : undefined } : undefined}
                  onMouseEnter={() => onHover?.(i)}
                  onClick={(e) => {
                    e.currentTarget.blur()
                    it.onPick()
                  }}
                >
                  <span className="truncate font-semibold" style={{ fontSize: BIG }}>
                    {it.label}
                  </span>
                  {(it.type || it.mult !== undefined) && (
                    <span className="flex items-center gap-1 text-slate-400" style={{ fontSize: SMALL }}>
                      {it.type && <Badge color={c}>{it.type}</Badge>}
                      {it.mult !== undefined && <Badge className={multClass(it.mult)}>{multText(it.mult)}</Badge>}
                      {it.pp && <span className="ml-1 truncate">PP {it.pp[0]}/{it.pp[1]}</span>}
                    </span>
                  )}
                </button>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
