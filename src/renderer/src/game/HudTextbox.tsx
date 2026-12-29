import { effectLabel } from '@shared/battle'
import type { ModernItem } from './ModernTextbox'
import { tr } from '@shared/lang/tr'
import ItemIcon from './ItemIcon'

// Bande de texte du combat au style HUD de l'interface (step 391), mêmes emplacements que celle du jeu :
// layout 0 = message sur toute la largeur, 1 = message à gauche + menu 2x2 à droite, 2 = attaques 2x2,
// 3 = page du Sac : 6 objets (3x2), puis une colonne « page » et « retour » (les deux dernières cases).
// Fond sombre quadrillé, cadre à équerres, boutons à coins coupés ; couleurs = variables CSS du HUD (assets/hud.css).
interface Props {
  layout: 0 | 1 | 2 | 3
  lines: string[]
  items?: ModernItem[]
  cursor?: number
  onHover?: (i: number) => void
  /** combat 3D plein écran : fonds transparents, texte ombré, cases en colonne en bas à droite */
  voile?: boolean
}

const BIG = 'clamp(13px, 2.1cqw, 24px)'
const MID = 'clamp(12px, 1.6cqw, 20px)'
const SMALL = 'clamp(10px, 1.45cqw, 16px)'
const line = (a: number): string => `rgb(var(--hud-rgb) / ${a})`
const soft = (a: number): string => `rgb(var(--hud-soft-rgb) / ${a})`
const CUT = 'polygon(10px 0, 100% 0, 100% calc(100% - 10px), calc(100% - 10px) 100%, 0 100%, 0 10px)'
// équerres aux 4 coins (même dessin que .hud-panel)
const brackets = (c: string, s = 12): string =>
  ['top left', 'top right', 'bottom left', 'bottom right']
    .map((p) => `linear-gradient(${c}, ${c}) ${p} / ${s}px 2px no-repeat, linear-gradient(${c}, ${c}) ${p} / 2px ${s}px no-repeat`)
    .join(', ')

function multText(m: number): string {
  return '×' + (m === 0.5 ? '½' : m === 0.25 ? '¼' : String(m))
}

function multColor(m: number): string {
  if (m === 0) return '#475569'
  if (m < 1) return '#b91c1c'
  if (m === 1) return '#475569'
  return '#15803d'
}

function Tag({ bg, size, children }: { bg?: string; size: string; children: React.ReactNode }) {
  return (
    <span
      className="font-semibold uppercase text-white"
      style={{
        fontSize: size,
        letterSpacing: '0.08em',
        background: bg ?? line(0.4),
        padding: '1px 8px',
        clipPath: 'polygon(5px 0, 100% 0, calc(100% - 5px) 100%, 0 100%)',
        textShadow: '0 1px 2px rgba(0,0,0,.6)'
      }}
    >
      {children}
    </span>
  )
}

// plein écran : le texte reste lisible sur le décor
const SHADOW = '0 0 3px #000, 0 1px 3px #000, 0 0 6px rgb(0 0 0 / 0.7)'
const panel = `linear-gradient(rgb(var(--hud-panel-rgb) / 0.56), rgb(var(--hud-panel-rgb) / 0.56))`

export default function HudTextbox({ layout, lines, items, cursor = 0, onHover, voile }: Props) {
  const turns = layout === 2 && !!items?.some((it) => it.side) // rotation : deux boutons de plus, à droite
  const shown = !items ? [] : turns ? items : items.slice(0, layout === 3 ? 8 : 4)
  const big = voile ? 'clamp(13px, calc(5px + 2.2cqw), 26px)' : BIG
  const small = voile && layout !== 0 ? 'clamp(10px, 3.2cqw, 16px)' : SMALL
  const column = voile && layout !== 3 && !turns
  return (
    <div
      className={voile ? 'flex h-full w-full flex-col justify-end' : 'h-full w-full'}
      style={{
        containerType: 'inline-size',
        // page du Sac : plus large que la colonne, vers la gauche
        ...(voile && layout === 3 ? { width: '177%', marginLeft: '-77%' } : {}),
        fontFamily: "'Bahnschrift', 'DIN Alternate', 'Segoe UI', system-ui, sans-serif",
        ...(voile ? {} : { background: `linear-gradient(${line(0.05)} 1px, transparent 1px) 0 0 / 18px 18px, linear-gradient(90deg, ${line(0.05)} 1px, transparent 1px) 0 0 / 18px 18px, radial-gradient(ellipse at 50% 0%, var(--hud-base), var(--hud-base2) 85%)`,
        borderTop: `2px solid ${line(0.7)}`,
        boxShadow: `0 -6px 18px rgb(var(--hud-glow-rgb) / 0.35)` })
      }}
    >
      <div className={voile ? `flex gap-2 ${layout === 0 || layout === 2 ? 'h-full' : layout === 1 ? 'h-[70%]' : ''}` : 'flex h-full gap-2 p-2'}>
        {(voile ? layout === 0 : layout < 2) && (
          <div
            className="relative overflow-hidden whitespace-pre-line px-5 py-3"
            style={{
              flex: layout === 0 ? 1 : '0 0 49%',
              fontSize: big,
              lineHeight: 1.4,
              color: '#f4f6fb',
              letterSpacing: '0.02em',
              background: `${brackets(line(1))}, linear-gradient(rgb(var(--hud-panel-rgb) / 0.75), rgb(var(--hud-panel-rgb) / 0.45))`,
              boxShadow: `inset 0 0 0 1px ${line(0.25)}, inset 0 0 18px ${line(0.08)}`
            }}
          >
            {/* petit repère animé en haut à gauche */}
            <span className="absolute left-2 top-2 h-1.5 w-1.5 animate-pulse" style={{ background: line(1), boxShadow: `0 0 6px ${line(1)}` }} />
            {lines.slice(-2).join('\n')}
          </div>
        )}
        {layout !== 0 && items && (
          <div className={voile ? 'grid min-w-0 flex-1 auto-rows-fr gap-1.5' : 'grid min-w-0 flex-1 grid-rows-2 gap-2'} style={{ gridTemplateColumns: layout === 3 ? 'repeat(3, minmax(0, 1fr)) minmax(0, 0.42fr)' : turns ? 'repeat(2, minmax(0, 1fr)) minmax(0, 0.6fr)' : column ? 'minmax(0, 1fr)' : 'repeat(2, minmax(0, 1fr))' }}>
            {shown.map((it, i, all) => {
              const nav = layout === 3 ? i - (all.length - 2) : -1 // 0 = page, 1 = retour
              const on = i === cursor && !it.disabled
              const c = it.color
              return (
                <button
                  key={i}
                  type="button"
                  tabIndex={-1}
                  disabled={it.disabled}
                  title={it.mult !== undefined ? effectLabel(it.mult) : undefined}
                  className="relative flex min-w-0 flex-col justify-center gap-1 px-4 py-1 text-left disabled:opacity-35"
                  style={{
                    clipPath: CUT,
                    ...(it.side ? { gridColumn: 3, gridRow: it.side } : nav >= 0 ? { gridColumn: 4, gridRow: nav + 1 } : layout === 3 ? { gridColumn: (i % 3) + 1, gridRow: Math.floor(i / 3) + 1 } : {}),
                    color: on ? '#fff' : voile ? '#eef0f5' : soft(0.95),
                    textShadow: voile ? SHADOW : undefined,
                    background: [
                      on ? brackets('#fff', 10) : '',
                      c ? `linear-gradient(90deg, ${c}, ${c}) left / 5px 100% no-repeat` : '',
                      on
                        ? `linear-gradient(90deg, ${c ? c + (voile ? '8c' : 'cc') : line(voile ? 0.55 : 0.75)}, ${c ? c + (voile ? '38' : '55') : line(voile ? 0.24 : 0.35)})`
                        : voile
                          ? `linear-gradient(90deg, ${c ? c + '2e' : 'transparent'}, transparent 70%), ${panel}`
                          : `linear-gradient(90deg, ${c ? c + '40' : 'rgb(var(--hud-panel-rgb) / 0.9)'}, rgb(var(--hud-panel-rgb) / 0.7))`
                    ]
                      .filter(Boolean)
                      .join(', '),
                    boxShadow: `inset 0 0 0 1px ${on ? line(0.9) : line(0.3)}`
                  }}
                  onMouseEnter={() => onHover?.(i)}
                  onClick={(e) => {
                    e.currentTarget.blur()
                    it.onPick()
                  }}
                >
                  <span className={`flex min-w-0 items-center gap-2 ${it.center ? 'justify-center' : ''}`}>
                    {it.icon !== undefined && <ItemIcon n={it.icon} size={48} />}
                    <span className="truncate font-bold uppercase" style={{ fontSize: layout === 3 ? MID : voile ? 'clamp(14px, 4.9cqw, 28px)' : BIG, letterSpacing: '0.08em', textShadow: on && !voile ? '0 0 8px rgba(255,255,255,.5)' : undefined }}>
                      {on && !it.center && it.icon === undefined ? '▸ ' : ''}
                      {it.label}
                    </span>
                    {it.note && (
                      <span className="ml-auto shrink-0 font-semibold" style={{ fontSize: small, fontVariantNumeric: 'tabular-nums', color: on ? '#fff' : soft(0.9) }}>
                        {it.note}
                      </span>
                    )}
                  </span>
                  {(it.type || it.mult !== undefined || it.pp || it.power !== undefined) && (
                    <span className="flex min-w-0 items-center gap-1.5" style={{ fontSize: small }}>
                      {it.type && <Tag bg={c} size={small}>{it.type}</Tag>}
                      {it.mult !== undefined && <Tag bg={multColor(it.mult)} size={small}>{multText(it.mult)}</Tag>}
                      {(it.power !== undefined || it.accuracy !== undefined) && (
                        <span className="ml-auto shrink-0 whitespace-pre font-semibold" style={{ letterSpacing: '0.06em', fontVariantNumeric: 'tabular-nums', color: soft(0.9) }}>
                          {it.power !== undefined && `${tr('PUI', 'POW')} ${it.power || '—'}`}
                          {it.accuracy !== undefined && `  ${tr('PRÉ', 'ACC')} ${it.accuracy ? it.accuracy + '%' : '—'}`}
                        </span>
                      )}
                      {it.pp && (
                        <span className="truncate font-semibold" style={{ marginLeft: it.power !== undefined || it.accuracy !== undefined ? '1.2em' : 'auto', letterSpacing: '0.06em', fontVariantNumeric: 'tabular-nums', color: it.pp[0] === 0 ? '#f87171' : soft(0.9) }}>
                          PP {it.pp[0]}/{it.pp[1]}
                        </span>
                      )}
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
