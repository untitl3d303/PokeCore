import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { DevAction, DevCatalog, DevMon, DevOption, DevPatch, DevView } from '@shared/dev'
import type { SlotSummary } from '@shared/mon'
import { useMenuNav } from './ui/useMenuNav'
import TextOverridesPanel from './dev/TextOverridesPanel'
import ContestTestPanel from './dev/ContestTestPanel'
import DevMovePanel from './dev/DevMovePanel'
import { tr } from '@shared/lang/tr'
import { word } from '@shared/lang/words'

// Menu développeur : outil de test. Ouvrir avec F9 (lanceur ou en jeu). Agit sur n'importe quelle sauvegarde.

const ODDS = [8192, 4096, 1024, 256, 64, 16, 2, 1]
const box = 'rounded-lg border-2 border-slate-700 bg-slate-800 px-2 py-1 text-sm outline-none focus:border-amber-400'
const btn = 'rounded-lg border-2 border-slate-700 bg-slate-800 px-3 py-1 text-sm font-semibold hover:border-slate-500'

function resolve(text: string, opts: DevOption[]): string | null {
  const t = text.trim().toLowerCase()
  if (!t) return null
  return (opts.find((o) => o.name.toLowerCase() === t || o.id === t) ?? null)?.id ?? null
}

function MonEditor({ m, cat, run }: { m: DevMon; cat: DevCatalog; run: (a: DevAction) => void }) {
  const [moves, setMoves] = useState<string[]>([])
  const nameOf = useCallback((id: string) => cat.moves.find((o) => o.id === id)?.name ?? id, [cat])
  useEffect(() => setMoves([0, 1, 2, 3].map((i) => (m.mon.moves[i] ? nameOf(m.mon.moves[i]) : ''))), [m.mon.moves, nameOf])
  const edit = (patch: DevPatch): void => run({ type: 'edit', spot: m.spot, patch })
  const where = m.spot.where === 'party' ? tr(`Équipe ${m.spot.index + 1}`, `Party ${m.spot.index + 1}`) : `PC ${m.spot.box + 1}-${m.spot.slot + 1}`
  return (
    <div className="rounded-xl border-2 border-slate-700 bg-slate-800/60 p-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs text-slate-500">{where}</span>
        <strong>{m.label}</strong>
        <span className="text-xs text-slate-400">{tr('Niv. ', 'Lv. ')}{m.mon.level} · {m.mon.nature}{m.mon.shiny ? ' · ✨' : ''}</span>
        <div className="ml-auto flex gap-1">
          <button type="button" className={btn} onClick={() => edit({ shiny: !m.mon.shiny })}>✨ Shiny</button>
          <button type="button" className={btn} onClick={() => edit({ ivs: { hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31 } })}>IV 31</button>
          <button type="button" className={btn} onClick={() => edit({ evs: { hp: 252, atk: 252, def: 0, spa: 0, spd: 0, spe: 6 } })}>EV</button>
          <button type="button" className={`${btn} hover:!border-rose-500`} onClick={() => run({ type: 'delete', spot: m.spot })}>🗑</button>
        </div>
      </div>
      <div className="mt-2 grid grid-cols-2 gap-2">
        {moves.map((v, i) => (
          <input key={i} list="dev-moves" value={v} placeholder={tr(`Attaque ${i + 1}`, `Move ${i + 1}`)} className={box}
            onChange={(e) => setMoves((cur) => cur.map((x, j) => (j === i ? e.target.value : x)))} />
        ))}
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <button type="button" className={btn} onClick={() => {
          const ids = moves.map((v) => resolve(v, cat.moves)).filter((x): x is string => x !== null)
          if (ids.length) edit({ moves: ids })
        }}>{tr('Appliquer les attaques', 'Apply moves')}</button>
        <label className="text-xs text-slate-400">{tr('Niveau', 'Level')} <input type="number" min={1} max={100} defaultValue={m.mon.level} key={m.mon.level} className={`${box} w-16`}
          onBlur={(e) => Number(e.target.value) !== m.mon.level && edit({ level: Number(e.target.value) })} /></label>
        <select value={m.mon.nature} className={box} onChange={(e) => edit({ nature: e.target.value })}>
          {cat.natures.map((n) => <option key={n} value={n}>{n}</option>)}
        </select>
        <input list="dev-items" placeholder={tr('Objet tenu', 'Held item')} defaultValue={m.mon.heldItem ?? ''} key={m.mon.heldItem ?? ''} className={`${box} w-32`}
          onBlur={(e) => { const id = resolve(e.target.value, cat.items); edit({ heldItem: id ?? '' }) }} />
      </div>
    </div>
  )
}

export default function DevMenu({ slots, initialSlot, onClose, onRefresh }: { slots: SlotSummary[]; initialSlot: string | null; onClose: () => void; onRefresh: () => void }) {
  const [slotId, setSlotId] = useState<string | null>(initialSlot ?? slots[0]?.id ?? null)
  useEffect(() => setSlotId(initialSlot ?? slots[0]?.id ?? null), [initialSlot, slots])
  const [cat, setCat] = useState<DevCatalog | null>(null)
  const [view, setView] = useState<DevView | null>(null)
  const [msg, setMsg] = useState('')
  const [species, setSpecies] = useState('')
  const [level, setLevel] = useState(50)
  const [shiny, setShiny] = useState(false)
  const [perfect, setPerfect] = useState(true)
  const [giveMoves, setGiveMoves] = useState('')
  const [customOdds, setCustomOdds] = useState('')
  const [itemName, setItemName] = useState('')
  const [qty, setQty] = useState(99)

  useEffect(() => { void window.api.devCatalog().then(setCat) }, [])
  useEffect(() => {
    if (!slotId) return setView(null)
    void window.api.devGet(slotId).then((r) => (r.ok ? setView(r.view) : (setView(null), setMsg(r.message))))
  }, [slotId])

  const run = useCallback((a: DevAction): void => {
    if (!slotId) return
    void window.api.devAct(slotId, a).then((r) => {
      if (r.view) setView(r.view)
      setMsg(r.ok ? 'OK' : r.message)
    })
  }, [slotId])

  const itemOpts = useMemo(() => cat?.items ?? [], [cat])
  const itemLabel = (key: string): string => itemOpts.find((o) => o.id === key)?.name ?? key

  // Clavier : flèches = bouton voisin, Entrée = cliquer ; seul Échap ferme (outil plein de champs, X / Retour arrière restent des lettres).
  const ref = useRef<HTMLDivElement>(null)
  useMenuNav(ref, {
    onKey: (e) => {
      if (e.key !== 'Escape') return false
      onClose()
      return true
    }
  })

  return (
    <div ref={ref} className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/95 p-6 text-slate-100">
      <div className="mx-auto flex max-w-3xl flex-col gap-4">
        <div className="flex items-center gap-3">
          <h1 className="text-2xl font-bold text-rose-400">{tr('🛠 Menu développeur', '🛠 Developer menu')}</h1>
          <button type="button" className={btn} title={tr('Relire la partie en cours (après avoir changé de sauvegarde ou joué)', 'Reload the current game (after switching saves or playing)')} onClick={onRefresh}>{tr('↻ Actualiser', '↻ Refresh')}</button>
          <button type="button" className={`${btn} ml-auto`} onClick={onClose}>{tr('Fermer', 'Close')}</button>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select value={slotId ?? ''} onChange={(e) => setSlotId(e.target.value)} className={box}>
            {slots.length === 0 && <option value="">{tr('(aucune sauvegarde)', '(no save)')}</option>}
            {slots.map((s) => <option key={s.id} value={s.id}>{s.trainerName} · {s.party.length} {word('Mon')} · {s.id}</option>)}
          </select>
          {view?.active && <span className="rounded bg-emerald-500/20 px-2 py-0.5 text-xs text-emerald-300">{tr('partie ouverte : changements en direct', 'game open: live changes')}</span>}
          {view?.tainted && <span className="rounded bg-rose-500/20 px-2 py-0.5 text-xs text-rose-300">{tr('partie modifiée : non certifiable', 'modified game: not certifiable')}</span>}
          <span className="text-xs text-amber-300">{msg}</span>
        </div>

        <DevMovePanel />
        <TextOverridesPanel />
        <ContestTestPanel />

        {view && cat && (
          <>
            <datalist id="dev-species">{cat.species.map((o) => <option key={o.id} value={o.name} />)}</datalist>
            <datalist id="dev-moves">{cat.moves.map((o) => <option key={o.id} value={o.name} />)}</datalist>
            <datalist id="dev-items">{itemOpts.map((o) => <option key={o.id} value={o.name} />)}</datalist>

            <section className="rounded-xl bg-slate-900 p-3">
              <h2 className="mb-2 font-semibold text-slate-300">{tr(`Taux de Shiny : 1 chance sur ${view.shinyOdds}`, `Shiny rate: 1 in ${view.shinyOdds}`)}</h2>
              <div className="flex flex-wrap items-center gap-2">
                {ODDS.map((o) => <button key={o} type="button" className={`${btn} ${view.shinyOdds === o ? '!border-amber-400' : ''}`} onClick={() => run({ type: 'shinyOdds', odds: o })}>{o === 1 ? tr('Toujours', 'Always') : `1/${o}`}</button>)}
                <input value={customOdds} onChange={(e) => setCustomOdds(e.target.value)} placeholder="1/N" className={`${box} w-20`} />
                <button type="button" className={btn} onClick={() => Number(customOdds) >= 1 && run({ type: 'shinyOdds', odds: Number(customOdds) })}>OK</button>
              </div>
            </section>

            <section className="rounded-xl bg-slate-900 p-3">
              <h2 className="mb-2 font-semibold text-slate-300">{tr('Donner un {#Mon}', 'Give a {#Mon}')}</h2>
              <div className="flex flex-wrap items-center gap-2">
                <input list="dev-species" value={species} onChange={(e) => setSpecies(e.target.value)} placeholder={tr('Espèce (nom ou id)', 'Species (name or id)')} className={`${box} w-44`} />
                <label className="text-xs text-slate-400">{tr('Niv.', 'Lv.')} <input type="number" min={1} max={100} value={level} onChange={(e) => setLevel(Number(e.target.value))} className={`${box} w-16`} /></label>
                <label className="flex items-center gap-1 text-xs"><input type="checkbox" checked={shiny} onChange={(e) => setShiny(e.target.checked)} /> Shiny</label>
                <label className="flex items-center gap-1 text-xs"><input type="checkbox" checked={perfect} onChange={(e) => setPerfect(e.target.checked)} /> IV 31</label>
              </div>
              <input value={giveMoves} onChange={(e) => setGiveMoves(e.target.value)} placeholder={tr('Attaques séparées par des virgules (vide = celles du niveau)', 'Moves separated by commas (empty = level-up moves)')} className={`${box} mt-2 w-full`} />
              <button type="button" className={`${btn} mt-2 !bg-amber-400 !text-slate-900`} onClick={() => {
                const id = resolve(species, cat.species)
                if (!id) return setMsg(tr('Espèce inconnue.', 'Unknown species.'))
                const moves = giveMoves.split(',').map((m) => resolve(m, cat.moves)).filter((x): x is string => x !== null)
                run({ type: 'give', species: id, level, shiny, perfectIvs: perfect, moves })
              }}>{tr('Donner', 'Give')}</button>
            </section>

            <section className="flex flex-col gap-2">
              <div className="flex items-center gap-2">
                <h2 className="font-semibold text-slate-300">{word('Mon')} ({view.mons.length})</h2>
                <button type="button" className={btn} onClick={() => run({ type: 'healAll' })}>{tr('Tout soigner', 'Heal all')}</button>
              </div>
              {view.mons.map((m) => <MonEditor key={m.mon.uid} m={m} cat={cat} run={run} />)}
            </section>

            <section className="rounded-xl bg-slate-900 p-3">
              <h2 className="mb-2 font-semibold text-slate-300">{tr('Argent et sac', 'Money and bag')}</h2>
              <div className="flex flex-wrap items-center gap-2">
                <label className="text-xs text-slate-400">{tr('Argent', 'Money')} <input type="number" defaultValue={view.money} key={view.money} className={`${box} w-28`} onBlur={(e) => run({ type: 'money', amount: Number(e.target.value) })} /></label>
                <button type="button" className={btn} onClick={() => run({ type: 'money', amount: 999999 })}>Max</button>
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <input list="dev-items" value={itemName} onChange={(e) => setItemName(e.target.value)} placeholder={tr('Objet', 'Item')} className={`${box} w-44`} />
                <input type="number" min={0} max={999} value={qty} onChange={(e) => setQty(Number(e.target.value))} className={`${box} w-20`} />
                <button type="button" className={btn} onClick={() => { const id = resolve(itemName, itemOpts); id ? run({ type: 'item', key: id, qty }) : setMsg(tr('Objet inconnu.', 'Unknown item.')) }}>{tr('Fixer la quantité', 'Set quantity')}</button>
                <button type="button" className={btn} onClick={() => run({ type: 'allItems' })}>{tr('Tous les objets ×999', 'All items ×999')}</button>
              </div>
              <div className="mt-2 flex flex-wrap gap-1 text-xs text-slate-400">
                {Object.entries(view.items).map(([k, n]) => <span key={k} className="rounded bg-slate-800 px-2 py-0.5">{itemLabel(k)} ×{n}</span>)}
              </div>
            </section>
          </>
        )}
      </div>
    </div>
  )
}
