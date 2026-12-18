// Choix des monstres capturés pour l'Arène : tous ceux du PC général (toutes les sauvegardes), en lecture seule.
// Badge légitime / non légitime ; refus clair si l'arène veut des légitimes seulement.
import { useEffect, useMemo, useState } from 'react'
import { tr } from '@shared/lang/tr'
import type { ArenaRules } from '@shared/arena/rules'
import type { ArenaCaughtMon } from '@shared/arena/team'

interface Props {
  rules: ArenaRules
  initial: string[]
  onPick: (uids: string[]) => void
}

export default function ArenaCaughtPicker({ rules, initial, onPick }: Props) {
  const [mons, setMons] = useState<ArenaCaughtMon[] | null>(null)
  const [sel, setSel] = useState<string[]>(initial)
  const [find, setFind] = useState('')
  const [trainer, setTrainer] = useState('')
  useEffect(() => {
    void window.api.arenaCaught().then(setMons).catch(() => setMons([]))
  }, [])

  const trainers = useMemo(() => [...new Set((mons ?? []).map((m) => m.trainer))].sort(), [mons])
  const why = (m: ArenaCaughtMon): string | null => {
    if (m.dead) return tr('ne peut pas combattre', 'cannot battle')
    if (!rules.gens.includes(m.gen)) return tr(`génération ${m.gen} non autorisée`, `generation ${m.gen} not allowed`)
    if (rules.legitOnly && m.legit.length > 0) return tr('arène réservée aux légitimes', 'legit-only arena')
    return null
  }
  const q = find.trim().toLowerCase()
  const shown = (mons ?? []).filter((m) => (!trainer || m.trainer === trainer) && (!q || m.name.toLowerCase().includes(q) || m.species.toLowerCase().includes(q)))
  const toggle = (uid: string): void => setSel(sel.includes(uid) ? sel.filter((u) => u !== uid) : sel.length < rules.teamSize ? [...sel, uid] : sel)
  const byUid = new Map((mons ?? []).map((m) => [m.uid, m]))

  if (!mons) return <div className="arena-note">{tr('Lecture du PC général…', 'Reading the general PC…')}</div>
  return (
    <div className="flex min-h-0 flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <input value={find} onChange={(e) => setFind(e.target.value)} placeholder={tr('Chercher…', 'Search…')} className="arena-in w-40" />
        <select value={trainer} onChange={(e) => setTrainer(e.target.value)} className="arena-in">
          <option value="">{tr('Toutes les sauvegardes', 'All saves')}</option>
          {trainers.map((t) => <option key={t} value={t}>{t}</option>)}
        </select>
        <span className="arena-note ml-auto">{tr('Rien ne quitte tes sauvegardes : l’Arène prend une copie le temps du combat.', 'Nothing leaves your saves: the Arena uses a copy for the battle.')}</span>
      </div>

      <div className="flex flex-wrap gap-1">
        <span className="arena-k" style={{ width: 'auto' }}>{tr(`Équipe ${sel.length}/${rules.teamSize}`, `Team ${sel.length}/${rules.teamSize}`)}</span>
        {sel.map((u) => (
          <button key={u} type="button" tabIndex={-1} onClick={() => toggle(u)} className="arena-opt on" title={tr('Retirer', 'Remove')}>
            {byUid.get(u)?.name ?? '?'} ✕
          </button>
        ))}
      </div>

      <div className="arena-frame grid min-h-0 grid-cols-2 gap-1 overflow-y-auto p-2" style={{ maxHeight: 360 }}>
        {shown.length === 0 && <div className="arena-note">{tr('Aucun monstre.', 'No monster.')}</div>}
        {shown.map((m) => {
          const no = why(m)
          const on = sel.includes(m.uid)
          return (
            <button
              key={m.uid}
              type="button"
              tabIndex={-1}
              disabled={!!no && !on}
              onClick={() => toggle(m.uid)}
              title={no ?? (m.legit.length > 0 ? m.legit.join(', ') : '')}
              className={`arena-opt flex items-center gap-2 text-left ${on ? 'on' : ''} ${no && !on ? 'opacity-40' : ''}`}
            >
              <span className="min-w-0 flex-1 truncate">
                {m.shiny && <span className="text-amber-300">✦ </span>}
                {m.name} <span className="text-slate-500">{m.name !== m.species ? `(${m.species}) ` : ''}{tr('N.', 'Lv.')}{m.level}</span>
              </span>
              <span className="text-[10px] text-slate-500">{m.trainer}{m.orphan ? '†' : ''}</span>
              <span className={`text-[10px] ${m.legit.length === 0 ? 'text-emerald-400' : 'text-rose-300'}`}>{m.legit.length === 0 ? tr('légitime', 'legit') : tr('non légitime', 'not legit')}</span>
            </button>
          )
        })}
      </div>
      <div className="arena-note">{tr('† sauvegarde supprimée. Passe la souris sur « non légitime » pour voir pourquoi.', '† deleted save. Hover « not legit » to see why.')}</div>
      <div className="flex justify-end">
        <button type="button" tabIndex={-1} disabled={sel.length === 0} onClick={() => onPick(sel)} className="arena-opt on">
          {tr('Prendre cette équipe', 'Use this team')}
        </button>
      </div>
    </div>
  )
}
