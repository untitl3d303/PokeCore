// Fenêtre « Mon équipe » de l'Arène : capturés (PC général) ou équipes de l'éditeur, selon les règles.
// L'équipe choisie est vérifiée par le main ; les problèmes sont affichés en clair sous la liste.
import { useEffect, useState } from 'react'
import { tr } from '@shared/lang/tr'
import type { ArenaRules } from '@shared/arena/rules'
import { emptySet, type ArenaBuildTeam } from '@shared/arena/team'
import { checkPick, useArenaPick } from './arenaPick'
import ArenaCaughtPicker from './ArenaCaughtPicker'
import ArenaTeamEditor from './ArenaTeamEditor'

const newId = (): string => Date.now().toString(36) + Math.random().toString(36).slice(2, 6)

function BuildPicker({ rules, onDone }: { rules: ArenaRules; onDone: () => void }) {
  const { pick } = useArenaPick()
  const [teams, setTeams] = useState<ArenaBuildTeam[] | null>(null)
  const [edit, setEdit] = useState<ArenaBuildTeam | null>(null)
  const [sel, setSel] = useState(pick?.kind === 'build' ? pick.teamId : '')
  useEffect(() => {
    void window.api.arenaTeamsGet().then(setTeams).catch(() => setTeams([]))
  }, [])

  async function store(next: ArenaBuildTeam[]): Promise<void> {
    setTeams(next)
    await window.api.arenaTeamsSet(next)
    if (pick?.kind === 'build') void checkPick(rules) // l'équipe choisie a peut-être changé
  }
  if (!teams) return <div className="arena-note">{tr('Chargement…', 'Loading…')}</div>
  if (edit) {
    return (
      <ArenaTeamEditor
        team={edit}
        rules={rules}
        onCancel={() => setEdit(null)}
        onSave={(t) => {
          setEdit(null)
          setSel(t.id)
          void store(teams.some((x) => x.id === t.id) ? teams.map((x) => (x.id === t.id ? t : x)) : [...teams, t])
        }}
      />
    )
  }
  const cur = teams.find((t) => t.id === sel)
  return (
    <div className="flex flex-col gap-2">
      <div className="arena-frame flex flex-col gap-1 p-2" style={{ maxHeight: 340, overflowY: 'auto' }}>
        {teams.length === 0 && <div className="arena-note">{tr('Aucune équipe : crée-en une, ou importe un texte Showdown.', 'No team yet: create one, or import a Showdown text.')}</div>}
        {teams.map((t) => (
          <button key={t.id} type="button" tabIndex={-1} onClick={() => setSel(t.id)} className={`arena-opt flex justify-between text-left ${sel === t.id ? 'on' : ''}`}>
            <span className="font-semibold">{t.name}</span>
            <span className="truncate text-slate-400">{t.sets.map((s) => s.name || s.species).join(' · ') || '—'}</span>
          </button>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="button" tabIndex={-1} onClick={() => setEdit({ id: newId(), name: tr(`Équipe ${teams.length + 1}`, `Team ${teams.length + 1}`), sets: [emptySet()] })} className="arena-opt">
          {tr('＋ Nouvelle équipe', '＋ New team')}
        </button>
        <button type="button" tabIndex={-1} disabled={!cur} onClick={() => cur && setEdit(cur)} className="arena-opt">{tr('Modifier', 'Edit')}</button>
        <button type="button" tabIndex={-1} disabled={!cur} onClick={() => cur && setEdit({ ...structuredClone(cur), id: newId(), name: `${cur.name} (2)` })} className="arena-opt">{tr('Copier', 'Copy')}</button>
        <button type="button" tabIndex={-1} disabled={!cur} onClick={() => { if (cur && confirm(tr(`Supprimer « ${cur.name} » ?`, `Delete « ${cur.name} »?`))) void store(teams.filter((t) => t.id !== cur.id)) }} className="arena-opt">
          {tr('Supprimer', 'Delete')}
        </button>
        <button type="button" tabIndex={-1} disabled={!cur || cur.sets.length === 0} onClick={() => { void checkPick(rules, { kind: 'build', teamId: sel }); onDone() }} className="arena-opt on ml-auto">
          {tr('Prendre cette équipe', 'Use this team')}
        </button>
      </div>
    </div>
  )
}

export default function ArenaTeamPicker({ rules, onClose }: { rules: ArenaRules; onClose: () => void }) {
  const { pick } = useArenaPick()
  const caught = rules.source === 'caught'
  return (
    <div className="arena-modal" onClick={onClose}>
      <div className="arena-modal-box arena-frame" onClick={(e) => e.stopPropagation()}>
        <div className="arena-rules-head">
          <span className="arena-rules-title">{tr('MON ÉQUIPE', 'MY TEAM')}</span>
          <span className="arena-note">
            {caught
              ? rules.legitOnly ? tr('Capturés · légitimes seulement', 'Caught · legit only') : tr('Capturés', 'Caught')
              : tr('Éditeur (façon Showdown)', 'Editor (Showdown style)')}
            {' · '}
            {tr(`${rules.teamSize} au plus`, `${rules.teamSize} at most`)}
          </span>
          <button type="button" tabIndex={-1} onClick={onClose} className="arena-opt">✕</button>
        </div>
        {caught ? (
          <ArenaCaughtPicker
            rules={rules}
            initial={pick?.kind === 'caught' ? pick.uids : []}
            onPick={(uids) => { void checkPick(rules, { kind: 'caught', uids }); onClose() }}
          />
        ) : (
          <BuildPicker rules={rules} onDone={onClose} />
        )}
      </div>
    </div>
  )
}
