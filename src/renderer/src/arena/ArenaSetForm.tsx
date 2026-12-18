// Éditeur d'un monstre de l'Arène, façon Showdown : espèce, surnom, niveau, sexe, objet, talent, nature,
// 4 attaques apprenables, EV, IV, Shiny (cosmétique). Les listes viennent du main (génération et bans des règles).
import { useEffect, useState } from 'react'
import { tr } from '@shared/lang/tr'
import { STAT_IDS, type StatId, type Stats } from '@shared/mon'
import type { ArenaRules } from '@shared/arena/rules'
import { TYPE_FR } from '@shared/team'
import type { ArenaCatalog, ArenaLearn, ArenaSet } from '@shared/arena/team'

const STAT_FR: Record<StatId, [string, string]> = { hp: ['PV', 'HP'], atk: ['Att', 'Atk'], def: ['Déf', 'Def'], spa: ['Att.Spé', 'SpA'], spd: ['Déf.Spé', 'SpD'], spe: ['Vit', 'Spe'] }
const SHORT: Record<string, StatId> = { atk: 'atk', def: 'def', spa: 'spa', spd: 'spd', spe: 'spe' }
const EV_MAX = 510

interface Named {
  id: string
  name: string
}
// Texte tapé -> identifiant du simulateur (nom affiché ou nom anglais, sans tenir compte des majuscules).
const findId = (list: Named[], text: string): string | undefined => {
  const t = text.trim().toLowerCase()
  return list.find((x) => x.name.toLowerCase() === t || x.id.toLowerCase() === t)?.id
}

// Champ texte avec liste de suggestions : accepte seulement une valeur de la liste.
function Pick({ list, value, onPick, listId, placeholder, disabled }: { list: Named[]; value: string; onPick: (id: string) => void; listId: string; placeholder?: string; disabled?: boolean }) {
  const shown = list.find((x) => x.id === value)?.name ?? value
  const [text, setText] = useState(shown)
  useEffect(() => setText(shown), [shown])
  return (
    <>
      <input
        list={listId}
        value={text}
        disabled={disabled}
        placeholder={placeholder}
        onChange={(e) => {
          setText(e.target.value)
          const id = e.target.value === '' ? '' : findId(list, e.target.value)
          if (id !== undefined) onPick(id)
        }}
        onBlur={() => setText(shown)}
        className="arena-in w-full"
      />
      <datalist id={listId}>
        {list.map((x) => <option key={x.id} value={x.name} />)}
      </datalist>
    </>
  )
}

function StatRow({ label, values, max, step, onChange }: { label: string; values: Stats; max: number; step: number; onChange: (s: Stats) => void }) {
  return (
    <div className="arena-row">
      <span className="arena-k" style={{ width: 40 }}>{label}</span>
      {STAT_IDS.map((k) => (
        <label key={k} className="flex flex-col items-center text-[10px] text-slate-400">
          {tr(...STAT_FR[k])}
          <input
            type="number"
            min={0}
            max={max}
            step={step}
            value={values[k]}
            onChange={(e) => onChange({ ...values, [k]: Math.max(0, Math.min(max, Math.round(Number(e.target.value) || 0))) })}
            className="arena-in w-14 text-center"
          />
        </label>
      ))}
    </div>
  )
}

interface Props {
  set: ArenaSet
  rules: ArenaRules
  catalog: ArenaCatalog
  onChange: (s: ArenaSet) => void
}

export default function ArenaSetForm({ set: s, rules, catalog, onChange }: Props) {
  const [learn, setLearn] = useState<ArenaLearn | null>(null)
  const put = (p: Partial<ArenaSet>): void => onChange({ ...s, ...p })
  useEffect(() => {
    let on = true
    if (!s.species) return setLearn(null)
    void window.api.arenaLearn(s.species, rules).then((l) => on && setLearn(l))
    return () => { on = false }
  }, [s.species, rules])

  function pickSpecies(id: string): void {
    if (!id || id === s.species) return
    void window.api.arenaLearn(id, rules).then((l) => {
      const keep = s.moves.filter((m) => l.moves.some((x) => x.id === m))
      onChange({ ...s, species: id, ability: l.abilities[0]?.id ?? '', gender: l.genders.length === 1 ? undefined : s.gender ?? 'M', moves: keep })
    })
  }

  const moves: Named[] = learn?.moves ?? []
  const evTotal = STAT_IDS.reduce((t, k) => t + s.evs[k], 0)
  const natureLabel = (n: ArenaCatalog['natures'][number]): string =>
    n.plus && n.minus ? `${n.name} (+${tr(...STAT_FR[SHORT[n.plus]])} −${tr(...STAT_FR[SHORT[n.minus]])})` : `${n.name} (${tr('neutre', 'neutral')})`
  const levelNote = rules.level === 'as-is' ? '' : tr(`ramené au niveau ${rules.level} au combat`, `set to level ${rules.level} in battle`)

  return (
    <div className="flex flex-col gap-1 text-xs">
      <div className="arena-row">
        <span className="arena-k">{tr('Espèce', 'Species')}</span>
        <div className="min-w-0 flex-1"><Pick list={catalog.species} value={s.species} onPick={pickSpecies} listId="arena-sp" placeholder={tr('Tape un nom…', 'Type a name…')} /></div>
      </div>
      <div className="arena-row">
        <span className="arena-k">{tr('Surnom', 'Nickname')}</span>
        <input value={s.name ?? ''} maxLength={12} onChange={(e) => put({ name: e.target.value || undefined })} className="arena-in w-32" />
        <span className="arena-k ml-3" style={{ width: 'auto' }}>{tr('Niveau', 'Level')}</span>
        <input type="number" min={1} max={100} value={s.level} onChange={(e) => put({ level: Math.max(1, Math.min(100, Math.round(Number(e.target.value) || 1))) })} className="arena-in w-14 text-center" />
        {levelNote && <span className="arena-note ml-1">{levelNote}</span>}
      </div>
      <div className="arena-row">
        <span className="arena-k">{tr('Sexe', 'Gender')}</span>
        {(learn?.genders ?? ['M', 'F']).map((g) => (
          <button key={g} type="button" tabIndex={-1} onClick={() => put({ gender: g === 'N' ? undefined : g })} className={`arena-opt ${(s.gender ?? 'N') === g || (learn?.genders.length === 1) ? 'on' : ''}`}>
            {g === 'M' ? '♂' : g === 'F' ? '♀' : tr('aucun', 'none')}
          </button>
        ))}
        <button type="button" tabIndex={-1} onClick={() => put({ shiny: !s.shiny || undefined })} className={`arena-box ml-4 ${s.shiny ? 'on' : ''}`}>
          <i />
          {tr('Shiny (cosmétique)', 'Shiny (cosmetic)')}
        </button>
      </div>
      <div className="arena-row">
        <span className="arena-k">{tr('Objet', 'Item')}</span>
        <div className="min-w-0 flex-1">
          {catalog.items.length > 0 ? (
            <Pick list={catalog.items} value={s.item ?? ''} onPick={(id) => put({ item: id || undefined })} listId="arena-it" placeholder={tr('aucun', 'none')} />
          ) : (
            <span className="arena-note">{tr('objets interdits par les règles', 'items banned by the rules')}</span>
          )}
        </div>
      </div>
      <div className="arena-row">
        <span className="arena-k">{tr('Talent', 'Ability')}</span>
        {(learn?.abilities ?? []).map((a, i) => (
          <button key={a.id} type="button" tabIndex={-1} onClick={() => put({ ability: a.id })} className={`arena-opt ${s.ability === a.id ? 'on' : ''}`} title={i === 2 ? tr('talent caché', 'hidden ability') : ''}>
            {a.name}{i === 2 ? ' (H)' : ''}
          </button>
        ))}
      </div>
      <div className="arena-row">
        <span className="arena-k">{tr('Nature', 'Nature')}</span>
        <select value={s.nature} onChange={(e) => put({ nature: e.target.value })} className="arena-in">
          {catalog.natures.map((n) => <option key={n.id} value={n.id}>{natureLabel(n)}</option>)}
        </select>
      </div>
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="arena-row">
          <span className="arena-k">{tr(`Attaque ${i + 1}`, `Move ${i + 1}`)}</span>
          <div className="min-w-0 flex-1">
            <Pick
              list={moves}
              value={s.moves[i] ?? ''}
              listId={`arena-mv${i}`}
              disabled={!learn}
              placeholder={tr('—', '—')}
              onPick={(id) => {
                const next = [...s.moves]
                if (id) next[i] = id
                else next.splice(i, 1)
                put({ moves: next.filter(Boolean).slice(0, 4) })
              }}
            />
          </div>
          {(() => {
            const mv = learn?.moves.find((m) => m.id === s.moves[i])
            return mv ? <span className="arena-note w-28 text-right">{TYPE_FR[mv.type.toLowerCase()] ?? mv.type} · {mv.cat === 'Status' ? tr('statut', 'status') : mv.power || '—'}</span> : null
          })()}
        </div>
      ))}
      <StatRow label="EV" values={s.evs} max={255} step={4} onChange={(evs) => put({ evs })} />
      <div className={`text-right text-[10px] ${evTotal > EV_MAX ? 'text-rose-400' : 'text-slate-500'}`}>{tr(`EV : ${evTotal} / ${EV_MAX}`, `EVs: ${evTotal} / ${EV_MAX}`)}</div>
      <StatRow label="IV" values={s.ivs} max={31} step={1} onChange={(ivs) => put({ ivs })} />
    </div>
  )
}
