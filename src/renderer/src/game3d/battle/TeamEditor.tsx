// Composer une équipe de six : la liste à gauche, le membre choisi à droite ; la légalité est dite en clair.
import { useEffect, useState } from 'react'
import type { Set7 } from '@shared/battle7Types'
import { tr } from '@shared/lang/tr'
import Modal from '../../ui/Modal'
import type { Catalog } from './catalog'
import MemberEditor from './MemberEditor'
import MonIcon from './MonIcon'
import { BTN } from './ui'

export default function TeamEditor({ title, catalog, team, onClose }: { title: string; catalog: Catalog; team: Set7[]; onClose(team: Set7[]): void }): React.JSX.Element {
  const [slots, setSlots] = useState<(Set7 | null)[]>(() => [0, 1, 2, 3, 4, 5].map((i) => team[i] ?? null))
  const [at, setAt] = useState(0)
  const [problems, setProblems] = useState<string[]>([])
  const members = slots.filter((s): s is Set7 => !!s)
  useEffect(() => {
    let dead = false
    if (members.length) void window.api.battle7.check(members).then((p) => !dead && setProblems(p))
    else setProblems([tr('Il faut au moins un membre.', 'At least one member is needed.')])
    return () => {
      dead = true
    }
  }, [slots])
  const change = (set: Set7 | null): void => setSlots((list) => list.map((s, i) => (i === at ? set : s)))

  return (
    <Modal title={title} wide onClose={() => onClose(members)}>
      <div className="flex h-[70vh] gap-3">
        <div className="flex w-56 shrink-0 flex-col gap-1.5">
          {slots.map((s, i) => (
            <button key={i} type="button" data-slot={i} aria-pressed={i === at} onClick={() => setAt(i)} className={`${BTN} flex h-12 items-center gap-2 text-left ${i === at ? 'ring-2 ring-[var(--accent)]' : ''}`}>
              {s ? <MonIcon icons={catalog.icons} species={s.species} /> : <span className="w-16 text-center text-slate-500">+</span>}
              <span className="truncate text-xs">{s ? (catalog.byId.get(s.species)?.name ?? s.species) : tr('Vide', 'Empty')}</span>
            </button>
          ))}
          <button type="button" data-random onClick={() => void window.api.battle7.random().then((t) => setSlots([0, 1, 2, 3, 4, 5].map((i) => t[i] ?? null)))} className={BTN}>
            {tr('Au hasard', 'Random')}
          </button>
          <button type="button" disabled={!slots[at]} onClick={() => change(null)} className={BTN}>
            {tr('Vider la place', 'Empty slot')}
          </button>
        </div>
        <MemberEditor key={at} catalog={catalog} member={slots[at]} onChange={change} />
      </div>
      <div className="flex items-center gap-3">
        <p data-problems className={`min-h-5 flex-1 text-sm ${problems.length ? 'text-rose-300' : 'text-emerald-300'}`}>
          {problems.length ? problems.join(' ') : tr('Équipe permise.', 'Legal team.')}
        </p>
        <button type="button" data-done onClick={() => onClose(members)} className={BTN}>
          {tr('Terminé', 'Done')}
        </button>
      </div>
    </Modal>
  )
}
