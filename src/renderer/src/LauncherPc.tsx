import { useEffect, useMemo, useState } from 'react'
import type { VaultMonView } from '@shared/vault'
import { BOX_SIZE } from '@shared/pcStorage'
import { arrangeVault, firstFreeSlot, moveInVault, vaultBoxCount, type VaultLayout } from '@shared/vaultLayout'
import { MonSprite, MonSummary } from './game/MonSummary'
import { tr } from '@shared/lang/tr'

type Filter = 'all' | 'legit' | 'illegit' | 'orphan'
const filters = (): { id: Filter; label: string }[] => [
  { id: 'all', label: tr('Tous', 'All') },
  { id: 'legit', label: tr('Légitimes', 'Legit') },
  { id: 'illegit', label: tr('Non légitimes', 'Not legit') },
  { id: 'orphan', label: tr('Sauvegarde supprimée', 'Save deleted') }
]

const LAYOUT_KEY = 'pokecoop.vaultLayout'
function loadLayout(): VaultLayout {
  try {
    return JSON.parse(localStorage.getItem(LAYOUT_KEY) ?? '{}') as VaultLayout
  } catch {
    return {}
  }
}

// PC général : tous les monstres de toutes les sauvegardes, rangés en boîtes (visible seulement dans le lanceur).
// Glisser-déposer = ranger. Les sauvegardes ne sont jamais modifiées.
export default function LauncherPc() {
  const [mons, setMons] = useState<VaultMonView[] | null>(null)
  const [filter, setFilter] = useState<Filter>('all')
  const [query, setQuery] = useState('')
  const [saved, setSaved] = useState<VaultLayout>(loadLayout)
  const [box, setBox] = useState(0)
  const [drag, setDrag] = useState<string | null>(null)
  const [hover, setHover] = useState<string | null>(null)
  const [chosen, setChosen] = useState<string | null>(null)

  useEffect(() => {
    void window.api.listVault().then(setMons).catch(() => setMons([]))
  }, [])

  const layout = useMemo(() => arrangeVault((mons ?? []).map((m) => m.uid), saved), [mons, saved])
  const filtered = filter !== 'all' || query.trim() !== ''
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase()
    return (mons ?? []).filter((m) => {
      if (filter === 'legit' && m.illegit) return false
      if (filter === 'illegit' && !m.illegit) return false
      if (filter === 'orphan' && !m.orphan) return false
      return !q || m.name.toLowerCase().includes(q) || m.species.toLowerCase().includes(q) || m.trainer.toLowerCase().includes(q)
    })
  }, [mons, filter, query])

  // Avec un filtre ou une recherche, les résultats sont tassés au début (pas de rangement possible).
  const cells = useMemo(() => {
    const map = new Map<number, VaultMonView>()
    if (filtered) shown.forEach((m, i) => map.set(i, m))
    else shown.forEach((m) => map.set(layout[m.uid], m))
    return map
  }, [filtered, shown, layout])
  const boxes = filtered ? Math.max(1, Math.ceil(shown.length / BOX_SIZE)) : vaultBoxCount(layout, BOX_SIZE)
  const current = Math.min(box, boxes - 1)
  const preview = mons?.find((m) => m.uid === (hover ?? chosen))

  function place(next: VaultLayout): void {
    setSaved(next)
    try {
      localStorage.setItem(LAYOUT_KEY, JSON.stringify(next))
    } catch {
      // pas grave : le rangement ne sera pas retenu
    }
  }
  function drop(slot: number): void {
    if (drag && !filtered) place(moveInVault(layout, drag, slot))
    setDrag(null)
  }
  // Relâcher sur une flèche : envoie dans la boîte voisine (première case libre) et l'affiche.
  function dropOnBox(target: number): void {
    if (drag && !filtered) {
      place(moveInVault(layout, drag, firstFreeSlot(layout, target * BOX_SIZE)))
      setBox(target)
    }
    setDrag(null)
  }
  const arrow = (delta: number, label: string) => {
    const target = (current + delta + boxes) % boxes
    return (
      <button
        type="button"
        tabIndex={-1}
        onClick={() => setBox(target)}
        onDragOver={(e) => {
          if (!filtered) e.preventDefault()
        }}
        onDrop={(e) => {
          e.preventDefault()
          dropOnBox(target)
        }}
        className="rounded-xl bg-slate-800 px-6 py-1 text-sm hover:bg-slate-700"
      >
        {label}
      </button>
    )
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        {filters().map((f) => (
          <button
            key={f.id}
            type="button"
            tabIndex={-1}
            onClick={() => {
              setFilter(f.id)
              setBox(0)
            }}
            className={`rounded-full px-3 py-1 text-xs ${filter === f.id ? 'bg-[var(--accent)] text-slate-950' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'}`}
          >
            {f.label}
          </button>
        ))}
        <input
          value={query}
          onChange={(e) => {
            setQuery(e.target.value)
            setBox(0)
          }}
          placeholder={tr('Chercher…', 'Search…')}
          className="ml-auto w-40 rounded-lg bg-slate-800 px-3 py-1 text-sm outline-none"
        />
      </div>
      <p className="text-xs text-slate-400">
        {mons === null
          ? tr('Chargement…', 'Loading…')
          : tr(
              `${shown.length} / ${mons.length} {#Mon}. ${filtered ? 'Retire le filtre pour ranger.' : 'Glisse un {#Mon} pour le ranger (sur une flèche : boîte voisine).'} Les sauvegardes ne changent pas.`,
              `${shown.length} / ${mons.length} {#Mon}. ${filtered ? 'Remove the filter to rearrange.' : 'Drag a {#Mon} to arrange it (onto an arrow: neighboring box).'} Your saves are not changed.`
            )}
      </p>

      <div className="flex gap-3">
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            {arrow(-1, '◀')}
            <span className="font-semibold">
              {tr('Boîte', 'Box')} {current + 1}/{boxes}
            </span>
            {arrow(1, '▶')}
          </div>
          <div className="grid grid-cols-6 gap-1" onMouseLeave={() => setHover(null)}>
            {Array.from({ length: BOX_SIZE }, (_, i) => {
              const slot = current * BOX_SIZE + i
              const m = cells.get(slot)
              return (
                <button
                  key={slot}
                  type="button"
                  tabIndex={-1}
                  draggable={Boolean(m) && !filtered}
                  title={m ? `${m.name} ${tr('N.', 'Lv.')}${m.level} · ${m.trainer}${m.orphan ? tr(' (sauvegarde supprimée)', ' (save deleted)') : ''}${m.illegit ? tr(' · non légit', ' · not legit') : ''}` : undefined}
                  onDragStart={(e) => {
                    if (!m) return
                    e.dataTransfer.effectAllowed = 'move'
                    e.dataTransfer.setData('text/plain', m.uid)
                    setDrag(m.uid)
                  }}
                  onDragOver={(e) => {
                    if (!filtered) e.preventDefault()
                  }}
                  onDrop={(e) => {
                    e.preventDefault()
                    drop(slot)
                  }}
                  onDragEnd={() => setDrag(null)}
                  onMouseEnter={() => setHover(m?.uid ?? null)}
                  onFocus={() => setHover(m?.uid ?? null)}
                  onClick={(e) => {
                    e.currentTarget.blur()
                    setChosen(m?.uid ?? null)
                  }}
                  className={`flex h-20 min-w-0 flex-col items-center justify-center rounded-xl border-2 text-xs ${
                    m && m.uid === chosen ? 'border-[var(--accent)] bg-slate-700' : m?.illegit ? 'border-rose-500/70 bg-rose-950/30' : 'border-transparent bg-slate-800/60 hover:bg-slate-800'
                  }`}
                >
                  {m && (
                    <>
                      <MonSprite dex={m.dex} shiny={m.shiny} className="h-14 w-14 shrink-0" />
                      <span className={`max-w-full truncate px-1 ${m.shiny ? 'text-[var(--accent)]' : 'text-slate-200'}`}>
                        {m.shiny ? '★ ' : ''}{tr('N.', 'Lv.')}{m.level} {m.name}
                      </span>
                    </>
                  )}
                </button>
              )
            })}
          </div>
        </div>

        {/* Hauteur fixée par la boîte : si la fiche l'agrandissait, la fenêtre centrée bougerait sous la souris. */}
        <div className="relative w-60 shrink-0">
        <div className="absolute inset-0 overflow-y-auto overflow-x-hidden rounded-xl bg-slate-800/60 p-2">
          {preview ? (
            <>
              <div className="mb-1 flex flex-wrap items-center gap-1 text-xs text-slate-400">
                <span>{tr('Dresseur : ', 'Trainer: ')}{preview.trainer}</span>
                {preview.orphan && <span className="rounded bg-slate-700 px-1.5 py-0.5 text-slate-300">{tr('sauvegarde supprimée', 'save deleted')}</span>}
                {preview.illegit && <span className="rounded bg-rose-500/20 px-1.5 py-0.5 text-rose-300">{tr('non légit', 'not legit')}</span>}
              </div>
              {preview.detail && <MonSummary mon={preview.detail} />}
            </>
          ) : (
            <div className="text-sm text-slate-500">{tr('Survole ou choisis un {#Mon} pour voir son résumé.', 'Hover or select a {#Mon} to see its summary.')}</div>
          )}
        </div>
        </div>
      </div>
    </div>
  )
}
