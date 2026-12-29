// La préparation : simple ou double, adversaire, les deux équipes, le terrain et son aperçu, la qualité d'image.
import { useEffect, useState } from 'react'
import type { Setup7 } from '@shared/battle7View'
import type { Set7 } from '@shared/battle7Types'
import { tr } from '@shared/lang/tr'
import { useQuality3d } from '../../settings/quality3d'
import type { Catalog } from './catalog'
import MonIcon from './MonIcon'
import { teamOf } from './setup'
import StagePreview from './StagePreview'
import TeamEditor from './TeamEditor'
import { BTN, FIELD, seg } from './ui'

interface Props {
  catalog: Catalog
  setup: Setup7
  onChange(setup: Setup7): void
  onStart(): void
  onClose(): void
  /** faux pendant qu'une autre fenêtre est ouverte */
  onEditing(open: boolean): void
}

function Row({ team, catalog, empty }: { team: Set7[] | null; catalog: Catalog; empty: string }): React.JSX.Element {
  if (!team?.length) return <p className="flex h-16 items-center text-sm text-slate-400">{empty}</p>
  return (
    <div className="flex h-16 items-center gap-1">
      {team.map((m, i) => (
        <span key={i} className="flex w-20 flex-col items-center rounded-lg bg-slate-800/70 py-0.5">
          <MonIcon icons={catalog.icons} species={m.species} />
          <span className="w-full truncate px-1 text-center text-[11px]">{catalog.byId.get(m.species)?.name ?? m.species}</span>
        </span>
      ))}
    </div>
  )
}

export default function PrepScreen({ catalog, setup, onChange, onStart, onClose, onEditing }: Props): React.JSX.Element {
  const [editing, setEditing] = useState<'team' | 'foe' | null>(null)
  const [problems, setProblems] = useState<string[]>([])
  const [quality, setQuality] = useQuality3d()
  const set = (patch: Partial<Setup7>): void => onChange({ ...setup, ...patch })
  const team = teamOf(setup, catalog.presets)
  useEffect(() => onEditing(editing !== null), [editing])
  useEffect(() => {
    let dead = false
    const all = [...(setup.teamChoice === 'custom' ? [setup.team] : []), ...(setup.foe ? [setup.foe] : [])]
    void Promise.all(all.map((t) => window.api.battle7.check(t))).then((p) => !dead && setProblems(p.flat()))
    return () => {
      dead = true
    }
  }, [setup])

  const title = 'text-sm font-bold text-[var(--accent)]'
  const box = 'flex flex-col gap-2 rounded-2xl border border-slate-700 bg-slate-900 p-3'
  const choice = <T,>(value: T, current: T, label: string, apply: () => void, key: string): React.JSX.Element => (
    <button key={key} type="button" data-opt={key} aria-pressed={value === current} onClick={apply} className={seg(value === current)}>
      {label}
    </button>
  )

  return (
    <div data-prep className="flex h-full min-h-0 flex-col gap-3 p-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-extrabold text-[var(--accent)]">{tr('Combat 3D', '3D battle')}</h1>
        <button type="button" onClick={onClose} className={BTN}>{tr('Retour (Échap)', 'Back (Esc)')}</button>
      </div>
      <div className="flex min-h-0 flex-1 gap-3">
        <div className="flex min-h-0 flex-[3] flex-col gap-3 overflow-y-auto">
          <section className={box}>
            <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
              <div className="flex gap-1.5">
                {choice('singles', setup.mode, tr('Simple', 'Single'), () => set({ mode: 'singles' }), 'singles')}
                {choice('doubles', setup.mode, tr('Double', 'Double'), () => set({ mode: 'doubles' }), 'doubles')}
              </div>
              <div className="flex items-center gap-1.5">
                <span className="text-sm text-slate-400">{tr('Adversaire', 'Opponent')}</span>
                {([tr('Facile', 'Easy'), tr('Normal', 'Normal'), tr('Difficile', 'Hard')] as const).map((label, i) =>
                  choice(i, setup.level, label, () => set({ level: i as 0 | 1 | 2 }), `level${i}`)
                )}
              </div>
            </div>
          </section>
          <section className={box}>
            <div className="flex items-center gap-2">
              <span className={title}>{tr('Ton équipe', 'Your team')}</span>
              <select data-team value={setup.teamChoice} onChange={(e) => set({ teamChoice: e.target.value })} className={`${FIELD} ml-auto`}>
                {catalog.presets.map((p) => (
                  <option key={p.id} value={`preset:${p.id}`}>{p.name}</option>
                ))}
                <option value="random">{tr('Au hasard', 'Random')}</option>
                <option value="custom">{tr('Composée à la main', 'Hand-made')}</option>
              </select>
              <button
                type="button"
                data-edit-team
                onClick={() => {
                  if (setup.teamChoice !== 'custom') set({ teamChoice: 'custom', team: team ?? setup.team })
                  setEditing('team')
                }}
                className={BTN}
              >
                {tr('Composer…', 'Build…')}
              </button>
            </div>
            <Row team={team} catalog={catalog} empty={setup.teamChoice === 'random' ? tr('Six {#Mon} tirés au sort au début du combat.', 'Six random {#Mon} at the start.') : tr('Équipe vide.', 'Empty team.')} />
          </section>
          <section className={box}>
            <div className="flex items-center gap-2">
              <span className={title}>{tr('Équipe adverse', 'Opposing team')}</span>
              <span className="ml-auto flex gap-1.5">
                {choice(false, !!setup.foe, tr('Au hasard', 'Random'), () => set({ foe: null }), 'foeRandom')}
                {choice(true, !!setup.foe, tr('Choisie…', 'Chosen…'), () => setEditing('foe'), 'foeChosen')}
              </span>
            </div>
            <Row team={setup.foe} catalog={catalog} empty={tr('Tirée au sort, de la même taille que la tienne.', 'Random, same size as yours.')} />
          </section>
          {problems.length > 0 && <p data-problems className="text-sm text-rose-300">{problems.join(' ')}</p>}
        </div>
        <section className={`${box} min-h-0 flex-[2]`}>
          <div className="flex items-center gap-2">
            <span className={title}>{tr('Terrain', 'Field')}</span>
            <select data-stage value={setup.stage ?? ''} onChange={(e) => set({ stage: e.target.value === '' ? null : Number(e.target.value) })} className={`${FIELD} ml-auto`}>
              <option value="">{tr('Au hasard', 'Random')}</option>
              {catalog.stages.map((s) => (
                <option key={s.id} value={s.id}>{s.label}</option>
              ))}
            </select>
          </div>
          <StagePreview stage={setup.stage} quality={quality} />
          <div className="flex items-center gap-1.5">
            <span className="text-sm text-slate-400">{tr('Image', 'Picture')}</span>
            {choice('console', quality, tr('Console', 'Console'), () => setQuality('console'), 'console')}
            {choice('enhanced', quality, tr('Amélioré', 'Enhanced'), () => setQuality('enhanced'), 'enhanced')}
          </div>
          <button type="button" data-start data-nav-default disabled={problems.length > 0 || (setup.teamChoice === 'custom' && !setup.team.length)} onClick={onStart} className="hud-btn rounded-2xl bg-rose-600 px-4 py-3 text-xl font-extrabold text-white hover:bg-rose-500 disabled:opacity-40">
            {tr('Combattre', 'Fight')}
          </button>
        </section>
      </div>
      {editing && (
        <TeamEditor
          title={editing === 'team' ? tr('Ton équipe', 'Your team') : tr('Équipe adverse', 'Opposing team')}
          catalog={catalog}
          team={editing === 'team' ? setup.team : (setup.foe ?? [])}
          onClose={(t) => {
            set(editing === 'team' ? { team: t } : { foe: t.length ? t : null })
            setEditing(null)
          }}
        />
      )}
    </div>
  )
}
