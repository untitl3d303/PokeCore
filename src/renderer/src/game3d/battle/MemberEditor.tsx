// Un membre d'équipe : espèce et forme (par recherche), quatre attaques, objet, talent, nature, niveau, chromatique.
import { useEffect, useMemo, useState } from 'react'
import type { SpeciesDetail7 } from '@shared/battle7Ipc'
import type { Set7 } from '@shared/battle7Types'
import { tr } from '@shared/lang/tr'
import type { Catalog } from './catalog'
import MonIcon from './MonIcon'
import { natures } from './natures'
import { BTN, categoryText, FIELD, plain, typeColor, typeName } from './ui'

export default function MemberEditor({ catalog, member, onChange }: { catalog: Catalog; member: Set7 | null; onChange(set: Set7): void }): React.JSX.Element {
  const [search, setSearch] = useState('')
  const [itemSearch, setItemSearch] = useState('')
  const [detail, setDetail] = useState<SpeciesDetail7 | null>(null)
  const species = member?.species
  useEffect(() => {
    let dead = false
    setDetail(null)
    setItemSearch('')
    if (species) void window.api.battle7.detail(species).then((d) => !dead && setDetail(d))
    return () => {
      dead = true
    }
  }, [species])

  const found = useMemo(() => {
    const q = plain(search)
    return q ? catalog.species.filter((s) => plain(s.name).includes(q) || s.id.includes(q) || String(s.num) === q).slice(0, 40) : []
  }, [search, catalog])

  const pickSpecies = (id: string): void => {
    setSearch('')
    void window.api.battle7.ready(id, member?.level ?? 50).then((set) => {
      if (set) onChange(set)
    })
  }

  const moves = useMemo(() => (detail ? detail.moves.slice().sort((a, b) => a.name.localeCompare(b.name)) : []), [detail])
  const items = useMemo(() => {
    const q = plain(itemSearch)
    const list = q ? catalog.items.filter((i) => plain(i.name).includes(q) || i.id.includes(q)) : catalog.items
    const current = catalog.items.find((i) => i.id === member?.item)
    return current && !list.includes(current) ? [current, ...list] : list
  }, [itemSearch, catalog, member?.item])

  const set = (patch: Partial<Set7>): void => {
    if (member) onChange({ ...member, ...patch })
  }
  const row = 'flex items-center gap-2 text-sm'
  const label = 'w-20 shrink-0 text-slate-400'

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      <div className="relative">
        <input data-search value={search} onChange={(e) => setSearch(e.target.value)} placeholder={tr('Chercher une espèce (nom ou numéro)…', 'Search a species (name or number)…')} className={`${FIELD} w-full`} />
        {search && (
          <div className="absolute z-10 mt-1 grid max-h-72 w-full grid-cols-3 gap-1 overflow-y-auto rounded-xl border border-slate-600 bg-slate-900 p-2 shadow-2xl">
            {found.map((s) => (
              <button key={s.id} type="button" data-species={s.id} onClick={() => pickSpecies(s.id)} className={`${BTN} flex items-center gap-1 px-1 py-0.5 text-left text-xs`}>
                <MonIcon icons={catalog.icons} species={s.id} />
                <span className="truncate">{s.name}</span>
              </button>
            ))}
            {!found.length && <span className="col-span-3 p-2 text-sm text-slate-400">{tr('Rien trouvé.', 'Nothing found.')}</span>}
          </div>
        )}
      </div>
      {!member ? (
        <p className="p-4 text-sm text-slate-400">{tr('Cherche une espèce pour remplir cette place.', 'Search a species to fill this slot.')}</p>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto pr-1">
          <div className="flex items-center gap-2">
            <MonIcon icons={catalog.icons} species={member.species} scale={1.5} />
            <span className="text-lg font-bold">{detail?.name ?? catalog.byId.get(member.species)?.name ?? member.species}</span>
            {detail?.types.map((t) => (
              <span key={t} className="rounded px-1.5 text-xs font-bold text-white" style={{ background: typeColor(t) }}>{typeName(t)}</span>
            ))}
          </div>
          {detail && detail.megaStones.length > 0 && (
            <div className="flex flex-wrap items-center gap-1 text-xs text-slate-300">
              {tr('Méga possible :', 'Mega possible:')}
              {detail.megaStones.map((m) => (
                <button key={m.id} type="button" onClick={() => set({ item: m.id })} className={`${BTN} px-2 py-0.5 text-xs ${member.item === m.id ? 'ring-2 ring-[var(--accent)]' : ''}`}>{m.name}</button>
              ))}
            </div>
          )}
          {[0, 1, 2, 3].map((k) => {
            const chosen = detail?.moves.find((m) => m.id === member.moves[k])
            return (
              <label key={k} className={row}>
                <span className={label}>{tr('Attaque', 'Move')} {k + 1}</span>
                <select
                  value={member.moves[k] ?? ''}
                  onChange={(e) => {
                    const next = [0, 1, 2, 3].map((i) => (i === k ? e.target.value : (member.moves[i] ?? '')))
                    set({ moves: next.filter(Boolean) })
                  }}
                  className={`${FIELD} min-w-0 flex-1`}
                >
                  <option value="">—</option>
                  {moves.map((m) => (
                    <option key={m.id} value={m.id} disabled={m.id !== member.moves[k] && member.moves.includes(m.id)}>{m.name}</option>
                  ))}
                </select>
                <span className="w-44 shrink-0 text-xs text-slate-400">
                  {chosen && (
                    <>
                      <span className="mr-1 rounded px-1 font-bold text-white" style={{ background: typeColor(chosen.type) }}>{typeName(chosen.type)}</span>
                      {categoryText(chosen.category)} {chosen.power > 1 ? chosen.power : ''}
                    </>
                  )}
                </span>
              </label>
            )
          })}
          <div className={row}>
            <span className={label}>{tr('Objet', 'Item')}</span>
            <input value={itemSearch} onChange={(e) => setItemSearch(e.target.value)} placeholder={tr('filtrer…', 'filter…')} className={`${FIELD} w-28`} />
            <select value={member.item ?? ''} onChange={(e) => set({ item: e.target.value || undefined })} className={`${FIELD} min-w-0 flex-1`}>
              <option value="">{tr('Aucun', 'None')}</option>
              {items.map((i) => (
                <option key={i.id} value={i.id}>{i.name}</option>
              ))}
            </select>
          </div>
          <label className={row}>
            <span className={label}>{tr('Talent', 'Ability')}</span>
            <select value={member.ability ?? ''} onChange={(e) => set({ ability: e.target.value })} className={`${FIELD} flex-1`}>
              {detail?.abilities.map((a) => (
                <option key={a.id} value={a.id}>{a.name}</option>
              ))}
            </select>
          </label>
          <label className={row}>
            <span className={label}>{tr('Nature', 'Nature')}</span>
            <select value={member.nature ?? 'serious'} onChange={(e) => set({ nature: e.target.value })} className={`${FIELD} flex-1`}>
              {natures().map((n) => (
                <option key={n.id} value={n.id}>{n.label}</option>
              ))}
            </select>
          </label>
          <div className={row}>
            <span className={label}>{tr('Niveau', 'Level')}</span>
            <input type="number" min={1} max={100} value={member.level ?? 50} onChange={(e) => set({ level: Math.max(1, Math.min(100, Math.round(Number(e.target.value)) || 1)) })} className={`${FIELD} w-20`} />
            <label className="ml-4 flex items-center gap-1">
              <input type="checkbox" checked={!!member.shiny} onChange={(e) => set({ shiny: e.target.checked })} />
              {tr('Chromatique', 'Shiny')}
            </label>
            <span className="ml-4 text-slate-400">{tr('Sexe', 'Gender')}</span>
            <select value={member.gender ?? ''} onChange={(e) => set({ gender: (e.target.value || undefined) as Set7['gender'] })} className={FIELD}>
              <option value="">{tr('Au hasard', 'Random')}</option>
              <option value="M">♂</option>
              <option value="F">♀</option>
            </select>
          </div>
        </div>
      )}
    </div>
  )
}
