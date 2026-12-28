import MoveInfo from './MoveInfo'
import { useEffect, useLayoutEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { TYPE_COLOR } from '@shared/battle'
import { typeId, type PcSortKey } from '@shared/pcSort'
import { STAT_IDS } from '@shared/mon'
import { STAT_LABELS, type TeamMonView } from '@shared/team'
import ItemIcon from './ItemIcon'
import { eggStepsText } from './eggStepsText'
import { SinnohRibbons } from './sinnohRibbons'
import { eggHint, IvHexagon, ivColor, MonSprite, RibbonList } from './MonSummary'
import { SinnohConditions } from './sinnohConditions'
import { tr } from '@shared/lang/tr'

// Pièces communes aux deux PC (jeu et lanceur) : cadre en largeur, cases, boutons de tri, fiche.

export const PC_BTN = 'flex h-10 shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded-xl bg-slate-800 px-4 text-[17px] font-semibold hover:bg-slate-700 disabled:opacity-40'

// Cadre de taille fixe (width x height), agrandi ou réduit pour tenir dans la fenêtre.
// tall : autres mesures quand la fenêtre est en hauteur (moitié d'écran) ; le contenu s'y range avec group-data-tall/pc:.
export function PcFrame({ width: w, height: h, tall, onBackdrop, children }: { width: number; height: number; tall?: { width: number; height: number }; onBackdrop?: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  const [zoom, setZoom] = useState(1)
  const [high, setHigh] = useState(false)
  const { width, height } = high && tall ? tall : { width: w, height: h }
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const scale = (sw: number, sh: number): number => Math.min((el.clientWidth * 0.96) / sw, (el.clientHeight * 0.94) / sh) || 1
    const fit = (): void => {
      setHigh(tall !== undefined && scale(tall.width, tall.height) > scale(w, h))
      setZoom(scale(width, height))
    }
    fit()
    const observer = new ResizeObserver(fit)
    observer.observe(el)
    return () => observer.disconnect()
  }, [width, height])
  return (
    <div
      ref={ref}
      className="absolute inset-0 flex items-center justify-center overflow-hidden"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onBackdrop?.()
      }}
    >
      <div
        data-tall={high || undefined}
        className="group/pc hud-menu flex shrink-0 flex-col gap-[14px] rounded-2xl border border-slate-700 bg-slate-900 px-[22px] pt-5 pb-[22px] text-slate-100 shadow-2xl"
        style={{ width, height, zoom }}
      >
        {children}
      </div>
    </div>
  )
}

export function TypeChips({ types }: { types?: string[] }) {
  if (!types?.length) return null
  return (
    <span className="flex gap-1">
      {types.map((t) => (
        <span key={t} className="px-1.5 text-[12px] leading-[17px] font-bold text-white" style={{ background: TYPE_COLOR[typeId(t) ?? ''] ?? '#64748b', textShadow: '0 1px 2px #000a' }}>
          {t}
        </span>
      ))}
    </span>
  )
}

export interface PcCellMon {
  name: string
  level: number
  dex: number
  form?: number // lettre de Zarbi
  shiny: boolean
  egg?: boolean
  dead?: boolean
  fainted?: boolean
  illegit?: boolean
  types?: string[]
}

interface CellProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'type' | 'tabIndex' | 'className'> {
  mon: PcCellMon | null | undefined
  team?: boolean // case d'équipe : image à gauche, types affichés
  selected?: boolean
  cursor?: boolean
}

export function PcCell({ mon, team, selected, cursor, onClick, ...rest }: CellProps) {
  const color = selected
    ? 'border-[var(--accent)] bg-slate-700'
    : mon?.illegit
      ? 'border-rose-500/70 bg-rose-950/30'
      : mon
        ? 'border-transparent bg-slate-800 hover:bg-slate-700'
        : 'border-dashed border-slate-800'
  return (
    <button
      type="button"
      tabIndex={-1}
      {...rest}
      onClick={(e) => {
        e.currentTarget.blur()
        onClick?.(e)
      }}
      className={`flex min-h-0 min-w-0 items-center overflow-hidden rounded-xl border-2 ${color} ${cursor ? 'outline-2 outline-sky-400 outline-solid' : ''} ${
        team ? `gap-3 px-3 text-left ${mon ? 'border-l-[var(--accent)]' : ''}` : 'flex-col justify-center px-1'
      }`}
    >
      {mon && (
        <>
          <MonSprite dex={mon.dex} form={mon.form} egg={mon.egg} shiny={mon.shiny} className={`${team ? 'h-[66px] w-[66px]' : 'h-[58px] w-[58px]'} shrink-0 ${mon.dead ? 'opacity-40 grayscale' : ''}`} />
          <span className={team ? 'flex min-w-0 flex-1 flex-col' : 'flex w-full min-w-0 items-baseline justify-center gap-1.5'}>
            <span className={`truncate text-[17px] font-bold ${mon.shiny ? 'text-[var(--accent)]' : ''}`}>
              {mon.shiny ? '★ ' : ''}
              {mon.name}
            </span>
            <span className="flex shrink-0 items-center gap-2 text-[14px] text-slate-400">
              {!mon.egg && <span>{tr('N.', 'Lv.')}{mon.level}</span>}
              {mon.dead ? <span className="text-red-400">{tr('Mort', 'Dead')}</span> : mon.fainted ? <span className="text-red-400">{tr('K.O.', 'Fainted')}</span> : null}
              {team && !mon.egg && <TypeChips types={mon.types} />}
            </span>
          </span>
        </>
      )}
    </button>
  )
}

const sorts = (): { key: PcSortKey; label: string }[] => [
  { key: 'dex', label: tr('N° {#Dex}', '{#Dex} No.') },
  { key: 'level', label: tr('Niveau', 'Level') },
  { key: 'name', label: tr('Nom A-Z', 'Name A-Z') },
  { key: 'type', label: tr('Type', 'Type') },
  { key: 'shiny', label: '★ Shiny' }
]

export function SortBar({
  active,
  all,
  disabled,
  onSort,
  onToggleAll
}: {
  active: PcSortKey | null
  all: boolean
  disabled?: boolean
  onSort: (key: PcSortKey) => void
  onToggleAll: () => void
}) {
  return (
    <div className="flex items-center gap-1.5">
      <span className="mr-1 text-[15px] tracking-widest text-slate-400">{tr('TRIER', 'SORT')}</span>
      {sorts().map((s) => (
        <button
          key={s.key}
          type="button"
          tabIndex={-1}
          disabled={disabled}
          onClick={() => onSort(s.key)}
          className={active === s.key ? `${PC_BTN} !bg-[var(--accent)] !text-slate-950` : PC_BTN}
        >
          {s.label}
        </button>
      ))}
      <button type="button" tabIndex={-1} disabled={disabled} aria-pressed={all} onClick={onToggleAll} className={`${PC_BTN} ml-2 font-normal text-slate-300`}>
        {tr('Toutes les boîtes', 'All Boxes')} {all ? '☑' : '☐'}
      </button>
    </div>
  )
}

// Trier toutes les boîtes défait le rangement du joueur : on demande avant.
export function confirmSortAll(all: boolean): boolean {
  return !all || window.confirm(tr("Trier toutes les boîtes ensemble ? L'ordre actuel sera perdu.", 'Sort all Boxes together? The current order will be lost.'))
}

// Attaques de la fiche : survol, clic ou Tab (manette : Select) déplie la fiche de l'attaque.
function PcMoves({ moves }: { moves: TeamMonView['moves'] }) {
  const [at, setAt] = useState<number | null>(null)
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key !== 'Tab') return
      e.preventDefault()
      setAt((i) => (i === null ? 0 : i + 1 < moves.length ? i + 1 : null))
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [moves.length])
  const m = at === null ? undefined : moves[at]
  return (
    <>
      <div className="grid grid-cols-2 gap-1 text-[15px]">
        {moves.map((v, i) => (
          <span key={v.id} onMouseEnter={() => setAt(i)} onClick={() => setAt(i)} className={`truncate bg-slate-900 px-2 py-1 ${i === at ? 'ring-2 ring-[var(--accent)]' : ''}`}>
            {v.name}
          </span>
        ))}
      </div>
      {m ? <MoveInfo move={m.id} pp={[m.pp, m.maxPp]} /> : <div className="text-[12px] text-slate-500">{tr('Survol ou Tab (manette : Select) : détail des attaques', 'Hover or Tab (pad: Select): move details')}</div>}
    </>
  )
}

// Fiche de droite, compacte : identité, attaques, stats / IV / EV et hexagone des IV.
export function PcSummary({ mon, tags, footer }: { mon: TeamMonView | null | undefined; tags?: ReactNode; footer?: ReactNode }) {
  return (
    <aside className="flex min-h-0 flex-col gap-2 border-t-[3px] border-[var(--accent)] bg-slate-800 px-4 py-3">
      <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto overflow-x-hidden">
        {tags}
        {!mon ? (
          <div className="text-[15px] text-slate-400">{tr('Survole un {#Mon} pour voir sa fiche.', 'Hover over a {#Mon} to see its summary.')}</div>
        ) : mon.egg ? (
          <div className="flex flex-col items-center gap-2 text-center text-[15px]">
            <MonSprite dex={mon.dex} egg shiny={false} className="h-32 w-32" />
            <div className="text-[25px] font-bold">{tr('OEUF', 'EGG')}</div>
            <div className="text-slate-400">{eggHint(mon.eggCycles ?? 0)}</div>
            {mon.eggSteps !== undefined && <div className="font-semibold">{eggStepsText(mon.eggSteps)}</div>}
          </div>
        ) : (
          <>
            <div className="flex items-center gap-3">
              <MonSprite dex={mon.dex} form={mon.form} shiny={mon.shiny} female={mon.gender === 'F'} className="h-[92px] w-[92px] shrink-0" />
              <div className="flex min-w-0 flex-col items-start gap-1">
                <div className={`max-w-full truncate text-[25px] leading-7 font-bold ${mon.shiny ? 'text-[var(--accent)]' : ''}`}>
                  {mon.shiny ? '★ ' : ''}
                  {mon.name}
                </div>
                <div className="text-[15px] text-slate-400">
                  {tr('N.', 'Lv.')}{mon.level}
                  {mon.gender === 'M' ? ' · ♂' : mon.gender === 'F' ? ' · ♀' : ''}
                  {mon.name !== mon.species ? ` · ${mon.species}` : ''}
                </div>
                <TypeChips types={mon.types} />
              </div>
            </div>
            <div className="grid grid-cols-[auto_1fr_auto_1fr] items-center gap-x-2 text-[14px]">
              <span className="text-slate-400">{tr('Nature', 'Nature')}</span>
              <span>{mon.nature}</span>
              <span className="text-slate-400">{tr('Objet', 'Item')}</span>
              <span className="flex items-center gap-1">{mon.heldItemNum ? <ItemIcon n={mon.heldItemNum} /> : null}{mon.heldItem ?? '—'}</span>
              <span className="text-slate-400">{tr('Talent', 'Ability')}</span>
              <span>{mon.ability}</span>
              <span className="text-slate-400" title={tr('Puissance Cachée', 'Hidden Power')}>{tr('P. Cachée', 'H. Power')}</span>
              <span>{mon.hiddenPower.type} {mon.hiddenPower.power}</span>
            </div>
            <PcMoves key={mon.uid} moves={mon.moves} />
            {mon.link && <div className="text-[14px] text-[var(--accent)]">{mon.link}</div>}
            <div className="flex items-center gap-2">
              <table className="w-[200px] shrink-0 border-collapse text-[14px]">
                <thead>
                  <tr className="text-slate-400">
                    <th />
                    <th className="font-normal">Stat</th>
                    <th className="font-normal">IV</th>
                    <th className="font-normal">EV</th>
                  </tr>
                </thead>
                <tbody>
                  {STAT_IDS.map((id) => (
                    <tr key={id} className="border-t border-slate-700 text-center">
                      <td className="text-left">
                        {STAT_LABELS[id]}
                        {mon.natureUp === id && <span className="text-red-300"> ▲</span>}
                        {mon.natureDown === id && <span className="text-sky-300"> ▼</span>}
                      </td>
                      <td>{mon.stats[id]}</td>
                      <td className={`font-semibold ${ivColor(mon.ivs[id])}`}>{mon.ivs[id]}</td>
                      <td>{mon.evs[id]}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="flex min-w-0 flex-1 justify-center">
                <IvHexagon ivs={mon.ivs} className="h-[160px] w-[160px]" />
                <RibbonList ribbons={mon.contestRibbons} artist={mon.artistRibbon} />
                <SinnohRibbons ribbons={mon.sinnohRibbons} ids={mon.dsRibbons} />
                <SinnohConditions cond={mon.cond} />
              </div>
            </div>
          </>
        )}
      </div>
      {footer}
    </aside>
  )
}
