// Éditeur d'une équipe « build » de l'Arène : 6 fiches au plus, vérification en direct avec les règles,
// import/export du texte Showdown (copier-coller depuis ou vers Showdown).
import { useEffect, useState } from 'react'
import { tr } from '@shared/lang/tr'
import type { ArenaRules } from '@shared/arena/rules'
import { emptySet, exportTeam, importTeam, type ArenaBuildTeam, type ArenaCatalog, type ArenaCheck } from '@shared/arena/team'
import ArenaSetForm from './ArenaSetForm'

interface Props {
  team: ArenaBuildTeam
  rules: ArenaRules
  onSave: (t: ArenaBuildTeam) => void
  onCancel: () => void
}

export default function ArenaTeamEditor({ team, rules, onSave, onCancel }: Props) {
  const [name, setName] = useState(team.name)
  const [sets, setSets] = useState(team.sets.length > 0 ? team.sets : [emptySet()])
  const [cur, setCur] = useState(0)
  const [catalog, setCatalog] = useState<ArenaCatalog | null>(null)
  const [check, setCheck] = useState<ArenaCheck | null>(null)
  const [text, setText] = useState<string | null>(null) // zone de texte Showdown ouverte
  const [note, setNote] = useState('')

  useEffect(() => {
    void window.api.arenaCatalog(rules).then(setCatalog)
  }, [rules])
  useEffect(() => {
    const filled = sets.filter((s) => s.species)
    const t = setTimeout(() => void window.api.arenaCheck({ kind: 'sets', sets: filled }, rules).then(setCheck), 250)
    return () => clearTimeout(t)
  }, [sets, rules])

  const label = (i: number): string => {
    const s = sets[i]
    if (!s.species) return tr('(vide)', '(empty)')
    return s.name || catalog?.species.find((x) => x.id === s.species)?.name || s.species
  }
  const remove = (i: number): void => {
    const next = sets.filter((_, j) => j !== i)
    setSets(next.length > 0 ? next : [emptySet()])
    setCur(Math.max(0, Math.min(cur, next.length - 1)))
  }
  function doImport(): void {
    const got = importTeam(text ?? '')
    if (got.length === 0) return setNote(tr('Rien de lisible dans le texte.', 'Nothing readable in the text.'))
    setSets(got)
    setCur(0)
    setText(null)
    setNote(tr(`${got.length} monstre(s) importé(s).`, `${got.length} monster(s) imported.`))
  }
  function openExport(): void {
    const t = exportTeam(sets.filter((s) => s.species))
    setText(t)
    void navigator.clipboard?.writeText(t).then(() => setNote(tr('Texte copié.', 'Text copied.')))
  }

  const problems = check?.problems ?? []
  return (
    <div className="flex min-h-0 flex-col gap-2">
      <div className="flex items-center gap-2">
        <span className="arena-k" style={{ width: 'auto' }}>{tr('Équipe', 'Team')}</span>
        <input value={name} maxLength={30} onChange={(e) => setName(e.target.value)} className="arena-in flex-1" />
        <button type="button" tabIndex={-1} onClick={() => setText(text === null ? '' : null)} className="arena-opt">{tr('Importer', 'Import')}</button>
        <button type="button" tabIndex={-1} onClick={openExport} className="arena-opt">{tr('Exporter', 'Export')}</button>
      </div>
      {text !== null && (
        <div className="flex flex-col gap-1">
          <textarea value={text} onChange={(e) => setText(e.target.value)} rows={8} placeholder={tr('Colle ici une équipe au format Showdown…', 'Paste a Showdown team here…')} className="arena-in font-mono text-[11px]" />
          <div className="flex gap-2">
            <button type="button" tabIndex={-1} onClick={doImport} className="arena-opt on">{tr('Remplacer l’équipe par ce texte', 'Replace the team with this text')}</button>
            <button type="button" tabIndex={-1} onClick={() => setText(null)} className="arena-opt">{tr('Fermer', 'Close')}</button>
          </div>
        </div>
      )}
      {note && <div className="arena-note">{note}</div>}

      <div className="flex flex-wrap gap-1">
        {sets.map((_, i) => (
          <button key={i} type="button" tabIndex={-1} onClick={() => setCur(i)} className={`arena-opt ${cur === i ? 'on' : ''}`}>
            {label(i)}
          </button>
        ))}
        {sets.length < 6 && (
          <button type="button" tabIndex={-1} onClick={() => { setSets([...sets, emptySet()]); setCur(sets.length) }} className="arena-opt">
            {tr('＋ Ajouter', '＋ Add')}
          </button>
        )}
        <button type="button" tabIndex={-1} onClick={() => remove(cur)} className="arena-opt ml-auto">{tr('Retirer celui-ci', 'Remove this one')}</button>
      </div>

      <div className="arena-frame min-h-0 overflow-y-auto p-3">
        {catalog ? (
          <ArenaSetForm key={cur} set={sets[cur]} rules={rules} catalog={catalog} onChange={(s) => setSets(sets.map((x, j) => (j === cur ? s : x)))} />
        ) : (
          <div className="arena-note">{tr('Chargement…', 'Loading…')}</div>
        )}
      </div>

      <div className={`text-xs ${problems.length > 0 ? 'text-rose-300' : 'text-emerald-400'}`}>
        {problems.length === 0 ? tr('✓ Équipe acceptée par les règles de cette arène.', '✓ Team accepted by this arena’s rules.') : problems.map((p, i) => <div key={i}>✗ {p.mon} : {p.why}</div>)}
      </div>
      <div className="flex justify-end gap-2">
        <button type="button" tabIndex={-1} onClick={onCancel} className="arena-opt">{tr('Annuler', 'Cancel')}</button>
        <button type="button" tabIndex={-1} onClick={() => onSave({ ...team, name: name.trim() || team.name, sets: sets.filter((s) => s.species) })} className="arena-opt on">
          {tr('Enregistrer', 'Save')}
        </button>
      </div>
    </div>
  )
}
