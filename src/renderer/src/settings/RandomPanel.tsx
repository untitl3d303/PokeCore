import { useEffect, useState } from 'react'
import { tr } from '@shared/lang/tr'
import { GEN7_PLAYABLE } from '@shared/gen7Gate'
import { GEN_ENDS, genOf, MAX_SPECIES, newSeed, type RandomOptions } from '@shared/randomizer/options'
import { clampRandom, genRomNeeded, lobbyGenCap } from '@shared/randomizer/gens'

import DsWarning, { AddDsButton, useGenCap } from './DsWarning'

const genRegion = (g: number): string => ['Kanto', 'Johto', 'Hoenn', 'Sinnoh', tr('Unys', 'Unova'), 'Kalos', 'Alola'][g - 1]

// Sous-menu du Random (comme un randomizer) : chaque bloc change une partie du jeu, tiré à partir d'une graine.
interface Props {
  value: RandomOptions
  onChange: (r: RandomOptions) => void
  coop: boolean
  readOnly: boolean
  others?: { name: string; gens?: number[] }[] // salon d'une partie pas encore commencée : les autres joueurs
}

type Opt<T extends string> = { id: T; label: string; help?: string }

export default function RandomPanel({ value, onChange, coop, readOnly, others }: Props) {
  const [species, setSpecies] = useState<string[]>([])
  const extra = GEN7_PLAYABLE ? 'Ceux de la 6 et de la 7 gardent les leurs (Ultra-Soleil) et le type Fée existe. ' : ''
  const extraEn = GEN7_PLAYABLE ? '6 and 7 keep their own (Ultra Sun) and the Fairy type exists. ' : ''
  const { cap, ds, refresh } = useGenCap()
  // Choix en cours : les générations sans images (chez moi ou chez un joueur du salon) sont retirées de l'affichage.
  // Partie figée : on montre ce qu'elle contient.
  const last = Math.min(cap ?? GEN_ENDS.length, lobbyGenCap(others ?? []))
  const r = (readOnly && !others) || cap === null ? value : clampRandom(value, last)
  const without = (g: number): string => (others ?? []).filter((p) => lobbyGenCap([p]) < g).map((p) => p.name).join(', ')
  const greyed = (g: number): string => {
    const names = without(g)
    return names
      ? tr(`Génération ${g} grisée : il manque la ROM à ${names} (${genRomNeeded(g)}).`, `Generation ${g} greyed out: ${names} lacks the ROM (${genRomNeeded(g)}).`)
      : tr(`Génération ${g} grisée : ${genRomNeeded(g)}.`, `Generation ${g} greyed out: ${genRomNeeded(g)}.`)
  }
  const lockedGens = GEN_ENDS.map((_, i) => i + 1).filter((g) => g > last)
  useEffect(() => {
    void window.api.getNames().then((n) => setSpecies(n?.species ?? []))
  }, [ds?.status])
  // Ce qui n'est que grisé (générations, starters) reste enregistré : il revient quand le joueur sans la ROM s'en va.
  const change = (next: RandomOptions): void =>
    onChange({ ...next, gens: next.gens === r.gens ? value.gens : next.gens, starters: next.starters === r.starters ? value.starters : next.starters })
  const toggleGen = (g: number, on: boolean): void => {
    const gens = on ? [...r.gens, g] : r.gens.filter((x) => x !== g)
    const hidden = value.gens.filter((x) => x > last)
    if (gens.length > 0) change({ ...r, gens: [...new Set([...gens, ...hidden])].sort((a, b) => a - b) }) // toujours au moins une génération
  }
  const put = <K extends keyof RandomOptions>(k: K, v: Partial<RandomOptions[K]>): void => {
    const cur = r[k]
    change({ ...r, [k]: typeof cur === 'object' ? { ...cur, ...v } : v })
  }
  const nameOf = (n: number): string => species[n] || tr(`n°${n}`, `#${n}`)

  return (
    <div className="grid gap-3 rounded-xl border border-slate-700 bg-slate-950/40 p-3 md:grid-cols-2">
      <div className="flex flex-wrap items-center gap-3 text-xs text-slate-400 md:col-span-2">
        <span>{tr('Graine :', 'Seed:')} <strong className="text-slate-200">{r.seed}</strong></span>
        {!readOnly && (
          <button type="button" tabIndex={-1} className="rounded-lg bg-slate-800 px-2 py-1 hover:bg-slate-700" onClick={() => change({ ...r, seed: newSeed() })}>
            {tr('Nouvelle graine', 'New seed')}
          </button>
        )}
        <span>{tr('Même graine et mêmes options = même monde.', 'Same seed and same options = same world.')}</span>
      </div>

      {coop && (
        <Box title={tr('Tirage en coop', 'Co-op draw')} wide>
          <Radio<'shared' | 'player'>
            value={r.perPlayer ? 'player' : 'shared'}
            readOnly={readOnly}
            opts={[
              { id: 'shared', label: tr('Commun à tous', 'Shared by everyone'), help: tr('Tous les joueurs ont le même starter et les mêmes {#Mon} par zone.', 'All players get the same starter and the same {#Mon} per area.') },
              { id: 'player', label: tr('Par joueur', 'Per player'), help: tr('Chaque joueur a son propre monde, avec les mêmes options.', 'Each player gets their own world, with the same options.') }
            ]}
            onPick={(v) => change({ ...r, perPlayer: v === 'player' })}
          />
        </Box>
      )}

      <Box title={tr('Générations qui peuvent apparaître', 'Generations that can appear')} wide>
        <div className="flex flex-wrap gap-x-5 gap-y-1">
          {GEN_ENDS.map((end, i) => {
            const g = i + 1
            const locked = g > last
            return <Check key={g} on={r.gens.includes(g)} off={readOnly || locked} label={`${g} · ${genRegion(g)} (${(GEN_ENDS[i - 1] ?? 0) + 1}-${end})`} onToggle={(v) => toggleGen(g, v)} />
          })}
          {!readOnly && ds && ds.status !== 'ok' && lockedGens.length > 0 && <AddDsButton onDone={refresh} />} {/* la ROM DS déjà là : c'est Ultra-Soleil qui manque, cherchée toute seule */}
        </div>
        {!readOnly && lockedGens.map((g) => (
          <p key={g} className="text-xs text-amber-300">{greyed(g)}</p>
        ))}
        <p className="text-xs text-slate-400">
          {tr(
            `S’applique à tout ce qui est tiré au hasard ci-dessous. Une évolution d’une génération non cochée est bloquée. Avec la 4 ou la 5, tous les {#Mon} apprennent leurs attaques de la 5e génération. ${extra}En coop, chaque joueur doit avoir les ROM des générations cochées.`,
            `Applies to everything drawn at random below. An evolution from an unchecked generation is blocked. With 4 or 5, all {#Mon} learn their generation 5 moves. ${extraEn}In co-op, each player needs the ROMs for the checked generations.`
          )}
        </p>
        <DsWarning random={r} onDone={refresh} />
      </Box>

      <Box title={tr('{#Mon} de départ', 'Starter {#Mon}')}>
        <Radio
          value={r.starters.mode}
          readOnly={readOnly}
          opts={[
            { id: 'unchanged', label: tr('Inchangés', 'Unchanged') },
            { id: 'custom', label: tr('Personnalisés', 'Custom') },
            { id: 'random', label: tr('Aléatoires (complètement)', 'Random (completely)') },
            { id: 'random2evo', label: tr('Aléatoires (de base, avec 2 évolutions)', 'Random (basic, with 2 evolutions)') }
          ]}
          onPick={(mode) => put('starters', { mode })}
        />
        {r.starters.mode === 'custom' && (
          <div className="mt-1 flex flex-wrap gap-2 pl-6">
            {r.starters.custom.map((n, i) => (
              <select
                key={i}
                tabIndex={-1}
                disabled={readOnly}
                value={n}
                onChange={(e) => {
                  const c = [...r.starters.custom] as [number, number, number]
                  c[i] = Number(e.target.value)
                  put('starters', { custom: c })
                }}
                className="rounded-lg bg-slate-800 px-2 py-1 text-sm"
              >
                {Array.from({ length: MAX_SPECIES }, (_, k) => k + 1).filter((s) => s === n || r.gens.includes(genOf(s))).map((s) => (
                  <option key={s} value={s}>{nameOf(s)}</option>
                ))}
              </select>
            ))}
          </div>
        )}
      </Box>

      <Box title={tr('{#Mon} fixes (légendaires, cadeaux, Ronflex…)', 'Fixed {#Mon} (legendaries, gifts, Snorlax…)')}>
        <Radio
          value={r.statics.mode}
          readOnly={readOnly}
          opts={[
            { id: 'unchanged', label: tr('Inchangés', 'Unchanged') },
            { id: 'swap', label: tr('Légendaires ↔ légendaires, normaux ↔ normaux', 'Legendaries ↔ legendaries, normal ↔ normal') },
            { id: 'random', label: tr('Aléatoires (complètement)', 'Random (completely)') },
            { id: 'similar', label: tr('Aléatoires (force similaire)', 'Random (similar strength)') }
          ]}
          onPick={(mode) => put('statics', { mode })}
        />
      </Box>

      <Box title={tr('{#Mon} sauvages', 'Wild {#Mon}')}>
        <Radio
          value={r.wild.mode}
          readOnly={readOnly}
          opts={[
            { id: 'unchanged', label: tr('Inchangés', 'Unchanged') },
            { id: 'random', label: tr('Aléatoires', 'Random'), help: tr('Chaque emplacement de rencontre reçoit un {#Mon} au hasard.', 'Each encounter slot gets a random {#Mon}.') },
            { id: 'area', label: tr('Zone : 1 pour 1', 'Area: 1 to 1'), help: tr('Dans une zone, chaque {#Mon} est remplacé par un autre partout où il apparaît : chaque zone a une poignée de {#Mon} au hasard.', 'In an area, each {#Mon} is replaced by another one everywhere it appears: each area has a handful of random {#Mon}.') },
            { id: 'global', label: tr('Global : 1 pour 1', 'Global: 1 to 1'), help: tr('Partout où un {#Mon} apparaît, il est remplacé par le même autre {#Mon}. Seule la règle « force similaire » s’ajoute.', 'Everywhere a {#Mon} appears, it is replaced by the same other {#Mon}. Only the “similar strength” rule can be added.') }
          ]}
          onPick={(mode) => put('wild', { mode })}
        />
        <Check on={r.wild.similar} off={readOnly || r.wild.mode === 'unchanged'} label={tr('Force similaire', 'Similar strength')} onToggle={(v) => put('wild', { similar: v })} />
      </Box>

      <Box title={tr('{#Mon} des dresseurs', 'Trainer {#Mon}')}>
        <select
          tabIndex={-1}
          disabled={readOnly}
          value={r.trainers.mode}
          onChange={(e) => put('trainers', { mode: e.target.value as RandomOptions['trainers']['mode'] })}
          className="w-full rounded-lg bg-slate-800 px-2 py-1.5 text-sm"
        >
          <option value="unchanged">{tr('Inchangés', 'Unchanged')}</option>
          <option value="random">{tr('Aléatoires', 'Random')}</option>
          <option value="even">{tr('Aléatoires (répartition égale)', 'Random (even distribution)')}</option>
          <option value="typed">{tr('Thème de type', 'Type theme')}</option>
          <option value="typedBoss">{tr('Thème de type (Arènes / Conseil 4 seulement)', 'Type theme (Gyms / Elite Four only)')}</option>
        </select>
      </Box>

      <Box title={tr('Échanges avec les PNJ', 'In-game trades')}>
        <Radio
          value={r.trades.mode}
          readOnly={readOnly}
          opts={[
            { id: 'unchanged', label: tr('Inchangés', 'Unchanged') },
            { id: 'given', label: tr('{#Mon} donné seulement', 'Given {#Mon} only') },
            { id: 'both', label: tr('{#Mon} demandé et donné', 'Requested and given {#Mon}') }
          ]}
          onPick={(mode) => put('trades', { mode })}
        />
        {(
          [
            ['nicknames', tr('Surnoms au hasard', 'Random nicknames')],
            ['ot', tr('Dresseur d’origine au hasard', 'Random original Trainer')],
            ['ivs', tr('IV au hasard', 'Random IVs')],
            ['items', tr('Objet tenu au hasard', 'Random held item')]
          ] as const
        ).map(([k, label]) => (
          <Check key={k} on={r.trades[k]} off={readOnly || r.trades.mode === 'unchanged'} label={label} onToggle={(v) => put('trades', { [k]: v })} />
        ))}
      </Box>

      <Box title={tr('Objets au sol', 'Field items')}>
        <Radio
          value={r.fieldItems.mode}
          readOnly={readOnly}
          opts={[
            { id: 'unchanged', label: tr('Inchangés', 'Unchanged') },
            { id: 'shuffle', label: tr('Mélangés', 'Shuffled') },
            { id: 'random', label: tr('Aléatoires', 'Random') },
            { id: 'even', label: tr('Aléatoires (répartition égale)', 'Random (even distribution)') }
          ]}
          onPick={(mode) => put('fieldItems', { mode })}
        />
        <Check on={r.fieldItems.banBad} off={readOnly || r.fieldItems.mode === 'unchanged'} label={tr('Bannir les objets inutiles', 'Ban useless items')} onToggle={(v) => put('fieldItems', { banBad: v })} />
        <p className="text-xs text-slate-400">{tr('Les objets clés et les CS (Carte Magn., Clé Secrète, Dent d’Or…) restent toujours à leur place, dans tous les modes.', 'Key items and HMs (Magnet Card, Secret Key, Gold Teeth…) always stay in place, in every mode.')}</p>
      </Box>

      <Box title={tr('Boutiques spéciales', 'Special shops')}>
        <Radio
          value={r.shops.mode}
          readOnly={readOnly}
          opts={[
            { id: 'unchanged', label: tr('Inchangées', 'Unchanged') },
            { id: 'shuffle', label: tr('Mélangées', 'Shuffled') },
            { id: 'random', label: tr('Aléatoires', 'Random') }
          ]}
          onPick={(mode) => put('shops', { mode })}
        />
        {(
          [
            ['banBad', tr('Bannir les objets inutiles', 'Ban useless items')],
            ['banRegular', tr('Bannir les objets des boutiques normales', 'Ban items from regular shops')],
            ['banOverpowered', tr('Bannir les objets trop forts', 'Ban overpowered items')],
            ['balancePrices', tr('Équilibrer les prix', 'Balance prices')],
            ['guaranteeEvo', tr('Garantir les objets d’évolution', 'Guarantee evolution items')],
            ['guaranteeX', tr('Garantir les objets X', 'Guarantee X items')]
          ] as const
        ).map(([k, label]) => (
          <Check key={k} on={r.shops[k]} off={readOnly || r.shops.mode === 'unchanged'} label={label} onToggle={(v) => put('shops', { [k]: v })} />
        ))}
      </Box>

      <Box title={tr('Ramassage (talent)', 'Pickup (ability)')}>
        <Radio
          value={r.pickup.mode}
          readOnly={readOnly}
          opts={[
            { id: 'unchanged', label: tr('Inchangé', 'Unchanged') },
            { id: 'random', label: tr('Aléatoire', 'Random') }
          ]}
          onPick={(mode) => put('pickup', { mode })}
        />
        <Check on={r.pickup.banBad} off={readOnly || r.pickup.mode === 'unchanged'} label={tr('Bannir les objets inutiles', 'Ban useless items')} onToggle={(v) => put('pickup', { banBad: v })} />
      </Box>
    </div>
  )
}

function Box({ title, wide, children }: { title: string; wide?: boolean; children: React.ReactNode }) {
  return (
    <fieldset className={`flex flex-col gap-1 rounded-xl border border-slate-700 px-3 pb-2 pt-1 ${wide ? 'md:col-span-2' : ''}`}>
      <legend className="px-1 text-sm font-semibold text-slate-200">{title}</legend>
      {children}
    </fieldset>
  )
}

function Radio<T extends string>({ value, opts, onPick, readOnly }: { value: T; opts: Opt<T>[]; onPick: (v: T) => void; readOnly: boolean }) {
  const help = opts.find((o) => o.id === value)?.help
  return (
    <div className="flex flex-col gap-0.5">
      {opts.map((o) => (
        <label key={o.id} className={`flex items-center gap-2 text-sm ${readOnly ? 'opacity-70' : 'cursor-pointer'}`}>
          <input type="radio" tabIndex={-1} disabled={readOnly} checked={value === o.id} onChange={() => onPick(o.id)} className="h-4 w-4 accent-[var(--accent)]" />
          {o.label}
        </label>
      ))}
      {help && <p className="pl-6 text-xs text-slate-400">{help}</p>}
    </div>
  )
}

function Check({ on, off, label, onToggle }: { on: boolean; off: boolean; label: string; onToggle: (v: boolean) => void }) {
  return (
    <label className={`flex items-center gap-2 text-sm ${off ? 'opacity-40' : 'cursor-pointer'}`}>
      <input type="checkbox" tabIndex={-1} disabled={off} checked={on} onChange={(e) => onToggle(e.target.checked)} className="h-4 w-4 accent-[var(--accent)]" />
      {label}
    </label>
  )
}
