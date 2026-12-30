// Panneau « Règles » de l'Arène : modifiable par l'hôte seulement, grisé pour les autres.
import { useEffect, useState } from 'react'
import { tr } from '@shared/lang/tr'
import { ARENA_GENS, ruleGen, type ArenaRules } from '@shared/arena/rules'

interface Props {
  rules: ArenaRules
  canEdit: boolean
  onChange: (r: ArenaRules) => void
}

function Opt({ on, label, edit, onClick }: { on: boolean; label: string; edit: boolean; onClick: () => void }) {
  return (
    <button type="button" tabIndex={-1} disabled={!edit} onClick={onClick} className={`arena-opt ${on ? 'on' : ''}`}>
      {label}
    </button>
  )
}
function Box({ on, label, edit, onClick }: { on: boolean; label: string; edit: boolean; onClick: () => void }) {
  return (
    <button type="button" tabIndex={-1} disabled={!edit} onClick={onClick} className={`arena-box ${on ? 'on' : ''}`}>
      <i />
      {label}
    </button>
  )
}

export default function ArenaRulesPanel({ rules: r, canEdit: e, onChange }: Props) {
  const set = (p: Partial<ArenaRules>): void => onChange({ ...r, ...p })
  const toggleGen = (g: number): void => {
    const gens = r.gens.includes(g) ? r.gens.filter((x) => x !== g) : [...r.gens, g].sort((a, b) => a - b)
    if (gens.length > 0) set({ gens })
  }
  const cup = r.format === 'cup4' || r.format === 'cup8'
  // 6e et 7e : l'hôte ne les coche qu'avec la ROM Ultra-Soleil (il peut toujours les décocher)
  const [ultra, setUltra] = useState(false)
  useEffect(() => {
    void window.api.battleStyleView?.().then((v) => setUltra(v.options.some((o) => o.id === 'ultra' && o.denied !== 'rom')))
  }, [])
  return (
    <div className="arena-frame arena-rules">
      <div className="arena-rules-head">
        <span className="arena-rules-title">{tr('RÈGLES', 'RULES')}</span>
        <span className="arena-note">{e ? tr('Tu es l’hôte : tu choisis', 'You are the host: you choose') : tr('Seul l’hôte peut les changer', 'Only the host can change them')}</span>
      </div>
      <div className="arena-row">
        <span className="arena-k">{tr('{#Mon}', '{#Mon}')}</span>
        <Opt on={r.source === 'caught'} label={tr('Capturés', 'Caught')} edit={e} onClick={() => set({ source: 'caught' })} />
        <Opt on={r.source === 'build'} label={tr('Éditeur', 'Builder')} edit={e} onClick={() => set({ source: 'build' })} />
        {r.source === 'caught' && <span className="ml-3"><Box on={r.legitOnly} label={tr('Légitimes seulement', 'Legit only')} edit={e} onClick={() => set({ legitOnly: !r.legitOnly })} /></span>}
      </div>
      <div className="arena-row">
        <span className="arena-k">{tr('Générations', 'Generations')}</span>
        {ARENA_GENS.map((g) => <Opt key={g} on={r.gens.includes(g)} label={String(g)} edit={e && (g < 6 || ultra || r.gens.includes(g))} onClick={() => toggleGen(g)} />)}
        {e && !ultra && ARENA_GENS.length > 5 && <span className="arena-note">{tr('6 et 7 : ROM Ultra-Soleil ou Ultra-Lune', '6 and 7: Ultra Sun or Ultra Moon ROM')}</span>}
        <span className="arena-auto">→ {tr(`règles de combat gen ${ruleGen(r)}`, `gen ${ruleGen(r)} battle rules`)}</span>
      </div>
      <div className="arena-row">
        <span className="arena-k">{tr('Niveau', 'Level')}</span>
        <Opt on={r.level === 'as-is'} label={tr('Tel quel', 'As is')} edit={e} onClick={() => set({ level: 'as-is' })} />
        <Opt on={r.level === 50} label={tr('Tous N.50', 'All Lv.50')} edit={e} onClick={() => set({ level: 50 })} />
        <Opt on={r.level === 100} label={tr('Tous N.100', 'All Lv.100')} edit={e} onClick={() => set({ level: 100 })} />
      </div>
      <div className="arena-row">
        <span className="arena-k">{tr('Équipe', 'Team')}</span>
        {[1, 2, 3, 4, 5, 6].map((n) => <Opt key={n} on={r.teamSize === n} label={String(n)} edit={e} onClick={() => set({ teamSize: n, pick: r.pick === r.teamSize ? n : Math.min(r.pick, n) })} />)}
        <span className="arena-note mx-2">{tr('on en choisit', 'pick')}</span>
        {[1, 2, 3, 4, 5, 6].filter((n) => n <= r.teamSize).map((n) => <Opt key={n} on={r.pick === n} label={String(n)} edit={e} onClick={() => set({ pick: n })} />)}
        <span className="ml-2"><Box on={r.preview} label={tr('Aperçu des équipes', 'Team preview')} edit={e} onClick={() => set({ preview: !r.preview })} /></span>
      </div>
      <div className="arena-row">
        <span className="arena-k">{tr('Objets tenus', 'Held items')}</span>
        <Box on={r.items} label={tr('Autorisés', 'Allowed')} edit={e} onClick={() => set({ items: !r.items })} />
        <span className="arena-k ml-4" style={{ width: 'auto' }}>{tr('Minuteur', 'Timer')}</span>
        <Opt on={r.timer === 'none'} label={tr('Aucun', 'None')} edit={e} onClick={() => set({ timer: 'none' })} />
        <Opt on={r.timer === 'turn60'} label={tr('60 s / tour', '60 s / turn')} edit={e} onClick={() => set({ timer: 'turn60' })} />
        <Opt on={r.timer === 'total5'} label={tr('5 min', '5 min')} edit={e} onClick={() => set({ timer: 'total5' })} />
      </div>
      {cup && (
        <div className="arena-row">
          <span className="arena-k">{tr('Tournoi', 'Cup')}</span>
          <Opt on={r.bestOf === 1} label={tr('1 manche', '1 game')} edit={e} onClick={() => set({ bestOf: 1 })} />
          <Opt on={r.bestOf === 3} label={tr('Au meilleur des 3', 'Best of 3')} edit={e} onClick={() => set({ bestOf: 3 })} />
          <span className="mx-2" />
          <Opt on={r.cupBattle === 'single'} label={tr('Simple', 'Single')} edit={e} onClick={() => set({ cupBattle: 'single' })} />
          <Opt on={r.cupBattle === 'double'} label={tr('Double', 'Double')} edit={e} onClick={() => set({ cupBattle: 'double' })} />
        </div>
      )}
      {r.source === 'caught' && r.legitOnly && (
        <div className="arena-row arena-note">
          {tr(
            'Légitime = capturé dans une vraie partie (tous les modes sauf le mode Super Bonbon), jamais touché par le menu dev, Shiny seulement au taux d’origine 1/8192.',
            'Legit = caught in a real game (any mode except Rare Candy mode), never touched by the dev menu, Shiny only at the original 1/8192 rate.'
          )}
        </div>
      )}
    </div>
  )
}
