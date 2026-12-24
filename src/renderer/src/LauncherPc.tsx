import { useEffect, useMemo, useState } from 'react'
import type { VaultMonView } from '@shared/vault'
import { BOX_SIZE } from '@shared/pcStorage'
import { arrangeVault, firstFreeSlot, moveInVault, packVault, vaultBoxCount, type VaultLayout } from '@shared/vaultLayout'
import { compareMons, type PcSortKey, type SortInfo } from '@shared/pcSort'
import { confirmSortAll, PC_BTN, PcCell, PcFrame, PcSummary, SortBar } from './game/PcWide'
import { tr } from '@shared/lang/tr'

type Filter = 'all' | 'legit' | 'illegit' | 'orphan'
const filters = (): { id: Filter; label: string }[] => [
  { id: 'all', label: tr('Tous', 'All') },
  { id: 'legit', label: tr('Légitimes', 'Legit') },
  { id: 'illegit', label: tr('Non légitimes', 'Not legit') },
  { id: 'orphan', label: tr('Sauvegarde supprimée', 'Save deleted') }
]

const sortInfo = (m: VaultMonView): SortInfo => ({ dex: m.dex, level: m.level, name: m.name, type: m.detail?.types[0] ?? '', shiny: m.shiny, egg: m.detail?.egg })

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
export default function LauncherPc({ onClose }: { onClose: () => void }) {
  const [mons, setMons] = useState<VaultMonView[] | null>(null)
  const [filter, setFilter] = useState<Filter>('all')
  const [query, setQuery] = useState('')
  const [saved, setSaved] = useState<VaultLayout>(loadLayout)
  const [box, setBox] = useState(0)
  const [drag, setDrag] = useState<string | null>(null)
  const [hover, setHover] = useState<string | null>(null)
  const [chosen, setChosen] = useState<string | null>(null)
  const [sortKey, setSortKey] = useState<PcSortKey | null>(null)
  const [sortAll, setSortAll] = useState(false)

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
    }).sort((a, b) => layout[a.uid] - layout[b.uid])
  }, [mons, filter, query, layout])

  // Avec un filtre ou une recherche, les résultats sont tassés au début (pas de rangement possible).
  const cells = useMemo(() => {
    const map = new Map<number, VaultMonView>()
    if (filtered) shown.forEach((m, i) => map.set(i, m))
    else shown.forEach((m) => map.set(layout[m.uid], m))
    return map
  }, [filtered, shown, layout])
  const boxes = filtered ? Math.max(1, Math.ceil(shown.length / BOX_SIZE)) : vaultBoxCount(layout, BOX_SIZE)
  const current = Math.min(box, boxes - 1)
  const preview = mons?.find((m) => m.uid === (hover ?? chosen)) ?? cells.get(current * BOX_SIZE)

  function place(next: VaultLayout, sorted: PcSortKey | null = null): void {
    setSortKey(sorted)
    setSaved(next)
    try {
      localStorage.setItem(LAYOUT_KEY, JSON.stringify(next))
    } catch {
      // pas grave : le rangement ne sera pas retenu
    }
  }
  // Tri : la boîte affichée, ou tout le PC général.
  function sort(key: PcSortKey): void {
    if (filtered || !mons || !confirmSortAll(sortAll)) return
    const compare = compareMons(key)
    const start = sortAll ? 0 : current * BOX_SIZE
    const picked = sortAll ? [...mons] : mons.filter((m) => Math.floor(layout[m.uid] / BOX_SIZE) === current)
    const uids = picked.sort((a, b) => compare(sortInfo(a), sortInfo(b))).map((m) => m.uid)
    place(packVault(layout, uids, start), key)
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
        onClick={() => {
          setBox(target)
          setSortKey(null)
        }}
        onDragOver={(e) => {
          if (!filtered) e.preventDefault()
        }}
        onDrop={(e) => {
          e.preventDefault()
          dropOnBox(target)
        }}
        className={PC_BTN}
      >
        {label}
      </button>
    )
  }

  const tags = preview && (
    <div className="flex flex-wrap items-center gap-1.5 text-[14px] text-slate-400">
      <span>{tr('Dresseur : ', 'Trainer: ')}{preview.trainer}</span>
      {preview.orphan && <span className="bg-slate-700 px-1.5 text-slate-300">{tr('sauvegarde supprimée', 'save deleted')}</span>}
      {preview.illegit && <span className="bg-rose-500/20 px-1.5 text-rose-300">{tr('non légit', 'not legit')}</span>}
    </div>
  )

  return (
    <PcFrame width={1600} height={678} onBackdrop={onClose}>
      <header className="flex h-[46px] shrink-0 items-center gap-4">
        <h2 className="shrink-0 text-[26px] font-semibold text-[var(--accent)]">{tr('PC général', 'Global PC')}</h2>
        <div className="flex items-center gap-2">
          {arrow(-1, '◀')}
          <span className="w-[150px] text-center text-[21px] font-semibold">
            {tr('Boîte', 'Box')} {current + 1}<span className="text-[15px] text-slate-400">/{boxes}</span>
          </span>
          {arrow(1, '▶')}
        </div>
        <SortBar active={sortKey} all={sortAll} disabled={filtered} onSort={sort} onToggleAll={() => setSortAll((v) => !v)} />
        <button type="button" tabIndex={-1} onClick={onClose} className={`${PC_BTN} ml-auto`}>
          {tr('Fermer (Échap)', 'Close (Esc)')}
        </button>
      </header>

      <div className="flex h-10 shrink-0 items-center gap-1.5">
        {filters().map((f) => (
          <button
            key={f.id}
            type="button"
            tabIndex={-1}
            onClick={() => {
              setFilter(f.id)
              setBox(0)
            }}
            className={filter === f.id ? `${PC_BTN} !bg-[var(--accent)] !text-[15px] !text-slate-950` : `${PC_BTN} !text-[15px]`}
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
          className="ml-2 h-10 w-56 rounded-lg bg-slate-800 px-3 text-[16px] outline-none"
        />
        <span className="ml-auto text-[14px] text-slate-400">
          {mons === null
            ? tr('Chargement…', 'Loading…')
            : tr(
                `${shown.length} / ${mons.length} {#Mon}. ${filtered ? 'Retire le filtre pour ranger.' : 'Glisse un {#Mon} pour le ranger (sur une flèche : boîte voisine).'} Les sauvegardes ne changent pas.`,
                `${shown.length} / ${mons.length} {#Mon}. ${filtered ? 'Remove the filter to rearrange.' : 'Drag a {#Mon} to arrange it (onto an arrow: neighboring box).'} Your saves are not changed.`
              )}
        </span>
      </div>

      <div className="grid h-[520px] shrink-0 grid-cols-[1fr_430px] gap-4">
        <div className="grid min-h-0 grid-cols-6 grid-rows-5 gap-2" onMouseLeave={() => setHover(null)}>
          {Array.from({ length: BOX_SIZE }, (_, i) => {
            const slot = current * BOX_SIZE + i
            const m = cells.get(slot)
            const egg = m?.detail?.egg
            return (
              <PcCell
                key={slot}
                mon={m ? { name: egg ? tr('OEUF', 'EGG') : m.name, level: m.level, dex: m.dex, form: m.form, shiny: m.shiny && !egg, egg, illegit: m.illegit } : null}
                selected={Boolean(m) && m?.uid === chosen}
                draggable={Boolean(m) && !filtered}
                title={m ? `${egg ? tr('OEUF', 'EGG') : m.name} · ${m.trainer}${m.orphan ? tr(' (sauvegarde supprimée)', ' (save deleted)') : ''}${m.illegit ? tr(' · non légit', ' · not legit') : ''}` : undefined}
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
                onClick={() => setChosen(m?.uid ?? null)}
              />
            )
          })}
        </div>
        <PcSummary mon={preview?.detail} tags={tags} />
      </div>
    </PcFrame>
  )
}
