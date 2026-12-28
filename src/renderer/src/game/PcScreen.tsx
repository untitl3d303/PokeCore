import { useUnysKit } from './unysKit'
import UnysPc from './unysPc'
import { useEffect, useState } from 'react'
import { isBackKey } from './controls'
import { uniqueSeals } from '@shared/sinnohSeals'
import { isConfirmKey, menuDirection, moveCursor } from './menuNav'
import { BOX_SIZE, PARTY_MAX, type PcAction, type PcMonView, type PcView } from '@shared/pcStorage'
import type { PcSortKey } from '@shared/pcSort'
import EvolutionScreen from './EvolutionScreen'
import type { EvoInfo } from '@shared/evolution'
import { confirmSortAll, PC_BTN, PcCell, PcFrame, PcSummary, SortBar, type PcCellMon } from './PcWide'
import { tr } from '@shared/lang/tr'

interface Props {
  onClose: () => void
  onSeals?: () => void // Sinnoh et Johto : éditeur des capsules
}

const PC_TALL = { width: 1240, height: 1190 } // moitié d'écran : la fiche passe sous les boîtes
const BOX_COLS = 6
const BOX_ROWS = BOX_SIZE / BOX_COLS

type DragSource = { kind: 'party'; index: number } | { kind: 'box'; slot: number }
type Selection = { kind: 'party'; index: number } | { kind: 'box'; slot: number } | null

const cell = (mon: PcMonView | null | undefined): PcCellMon | null =>
  mon ? { ...mon, fainted: mon.hp <= 0, types: mon.detail?.types } : null

export default function PcScreen({ onClose, onSeals }: Props) {
  const [view, setView] = useState<PcView | null>(null)
  const [selected, setSelected] = useState<Selection>(null)
  const [cursor, setCursor] = useState<{ zone: 'party' | 'box'; i: number }>({ zone: 'box', i: 0 })
  const [evo, setEvo] = useState<EvoInfo | null>(null)
  const [note, setNote] = useState('')
  const [drag, setDrag] = useState<DragSource | null>(null)
  const [hover, setHover] = useState<Selection>(null)
  const [sortKey, setSortKey] = useState<PcSortKey | null>(null)
  const [sortAll, setSortAll] = useState(false)
  const [renaming, setRenaming] = useState<string | null>(null) // nom de boîte en cours de saisie
  const unys = useUnysKit()

  async function tryEvolve(uid: string): Promise<void> {
    const e = await window.api.evoCheck(uid)
    if (e) setEvo(e)
    else setNote(tr("Il ne peut pas évoluer pour l'instant.", "It can't evolve right now."))
  }

  useEffect(() => {
    void window.api.getPc().then(setView)
  }, [])

  async function openSeals(): Promise<void> {
    const d = await window.api.sinnohSeals({ kind: 'edit' })
    if (d && uniqueSeals(d.seals) > 0) onSeals?.()
    else setNote(tr("Tu n'as pas encore de sceau.", "You don't have any seal yet."))
  }

  async function act(action: PcAction): Promise<void> {
    const next = await window.api.pcAct(action)
    setView(next)
    setSortKey(action.type === 'sort' ? action.key : null)
    if (action.type !== 'show') setSelected(null)
  }

  const box = view?.current ?? 0
  const slots = view?.boxes[box] ?? []
  const monAt = (s: Selection): PcMonView | null | undefined => (!view || !s ? null : s.kind === 'party' ? view.party[s.index] : slots[s.slot])
  const chosen = monAt(selected)

  // Glisser-déposer : relâcher sur une case de la boîte ou sur une case de l'équipe.
  function dropOnSlot(slot: number): void {
    const from = drag
    setDrag(null)
    if (!from) return
    if (from.kind === 'party') void act({ type: 'deposit', partyIndex: from.index, box, slot })
    else if (from.slot !== slot) void act({ type: 'move', from: { box, slot: from.slot }, to: { box, slot } })
  }
  function dropOnParty(index?: number): void {
    const from = drag
    setDrag(null)
    if (from?.kind !== 'box') return
    if (index !== undefined) void act({ type: 'deposit', partyIndex: index, box, slot: from.slot }) // échange avec ce membre
    else void act({ type: 'withdraw', box, slot: from.slot })
  }
  const atCursor: Selection = cursor.zone === 'party' ? { kind: 'party', index: cursor.i } : { kind: 'box', slot: cursor.i }
  const previewed = monAt(hover) ?? chosen ?? monAt(atCursor) ?? view?.party[0]

  function sort(key: PcSortKey): void {
    if (confirmSortAll(sortAll)) void act({ type: 'sort', key, box, all: sortAll })
  }
  function rename(): void {
    if (renaming?.trim()) void act({ type: 'rename', box, name: renaming })
    setRenaming(null)
  }

  // HeartGold : fonds offerts par M. Primo, l'un après l'autre, puis aucun
  const walls = view?.walls
  const wall = walls?.list.find((w) => w.id === walls.current)
  function nextWall(): void {
    if (!walls) return
    const at = walls.list.findIndex((w) => w.id === walls.current)
    void act({ type: 'wallpaper', box, id: walls.list[at + 1]?.id ?? null })
  }

  function clickSlot(slot: number, keyboard = false): void {
    if (selected?.kind === 'party') {
      void act({ type: 'deposit', partyIndex: selected.index, box, slot })
    } else if (keyboard && selected?.kind === 'box' && selected.slot === slot) {
      void act({ type: 'withdraw', box, slot }) // au clavier, valider une seconde fois sur le même monstre le retire
    } else if (selected?.kind === 'box') {
      void act({ type: 'move', from: { box, slot: selected.slot }, to: { box, slot } })
    } else {
      setSelected(slots[slot] ? { kind: 'box', slot } : null)
    }
  }

  // Clavier : flèches / WASD / ZQSD pour le curseur, Entrée ou Espace pour valider, Échap pour annuler ou fermer,
  // PageHaut / PageBas pour changer de boîte, Suppr pour relâcher.
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.target instanceof HTMLInputElement) return // saisie du nom de boîte
      if (isBackKey(e)) {
        if (selected) setSelected(null)
        else onClose()
        return
      }
      if (!view) return
      if (onSeals && e.code === 'KeyC') return void openSeals()
      if (e.key === 'PageUp' || e.key === 'PageDown') {
        const n = view.names.length
        void act({ type: 'show', box: (box + (e.key === 'PageUp' ? n - 1 : 1)) % n })
        return
      }
      if (e.key === 'Delete' && selected?.kind === 'box' && chosen) {
        if (window.confirm(tr(`Relâcher ${chosen.name} ? C'est définitif.`, `Release ${chosen.name}? This is permanent.`))) void act({ type: 'release', box, slot: selected.slot })
        return
      }
      const dir = menuDirection(e.keyCode)
      if (dir) {
        e.preventDefault()
        setCursor((c) => {
          if (c.zone === 'party') {
            if (dir === 'up') return { zone: 'party', i: Math.max(0, c.i - 1) }
            if (dir === 'down') return { zone: 'party', i: Math.min(view.party.length - 1, c.i + 1) }
            if (dir === 'right') return { zone: 'box', i: Math.min(c.i, BOX_ROWS - 1) * BOX_COLS }
            return c
          }
          if (dir === 'left' && c.i % BOX_COLS === 0 && view.party.length > 0) {
            return { zone: 'party', i: Math.min(Math.floor(c.i / BOX_COLS), view.party.length - 1) }
          }
          return { zone: 'box', i: moveCursor(c.i, dir, BOX_SIZE, BOX_COLS) }
        })
      } else if (isConfirmKey(e.keyCode)) {
        e.preventDefault()
        if (cursor.zone === 'party') {
          if (view.party[cursor.i]) setSelected({ kind: 'party', index: cursor.i })
        } else clickSlot(cursor.i, true)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  if (!view) return null
  const evoLayer = evo && (
    <EvolutionScreen
      evo={evo}
      onDone={(evolved, message) => {
        setEvo(null)
        setNote(evolved ? message : '')
        void act({ type: 'show', box })
      }}
    />
  )
  if (unys) {
    const spot = (s: Selection): { zone: 'party' | 'box'; i: number } | null => (!s ? null : { zone: s.kind, i: s.kind === 'party' ? s.index : s.slot })
    const doRelease = (): void => {
      if (selected?.kind === 'box' && chosen && window.confirm(tr(`Relâcher ${chosen.name} ? C'est définitif.`, `Release ${chosen.name}? This is permanent.`))) void act({ type: 'release', box, slot: selected.slot })
    }
    const mine =
      !selected || !chosen
        ? []
        : [
            ...(selected.kind === 'party'
              ? [{ label: tr('Déposer', 'Deposit'), run: () => void act({ type: 'deposit', partyIndex: selected.index, box }) }]
              : !chosen.dead
                ? [{ label: tr('Retirer', 'Withdraw'), run: () => void act({ type: 'withdraw', box, slot: selected.slot }) }]
                : (view.revivesLeft ?? 0) > 0
                  ? [{ label: tr(`Ressusciter (${view.revivesLeft})`, `Revive (${view.revivesLeft})`), run: () => void act({ type: 'revive', box, slot: selected.slot }) }]
                  : []),
            { label: tr('Évoluer', 'Evolve'), run: () => void tryEvolve(chosen.uid) },
            ...(selected.kind === 'box' ? [{ label: tr('Relâcher', 'Release'), run: doRelease }] : [])
          ]
    return (
      <div className="absolute inset-0 z-20">
        {evoLayer}
        <UnysPc
          kit={unys}
          view={view}
          cursor={cursor}
          selected={spot(selected)}
          shown={previewed}
          note={note}
          clickSlot={(slot) => clickSlot(slot)}
          clickParty={(i) => (selected?.kind === 'box' ? void act({ type: 'deposit', partyIndex: i, box, slot: selected.slot }) : view.party[i] && setSelected({ kind: 'party', index: i }))}
          show={(d) => void act({ type: 'show', box: (box + d + view.names.length) % view.names.length })}
          sort={sort}
          sortAll={sortAll}
          toggleAll={() => setSortAll((v) => !v)}
          rename={(name) => void act({ type: 'rename', box, name })}
          actions={mine}
          drop={(from, to) => {
            if (from.zone === 'box' && to.zone === 'box') void act({ type: 'move', from: { box, slot: from.i }, to: { box, slot: to.i } })
            else if (from.zone === 'party' && to.zone === 'box') void act({ type: 'deposit', partyIndex: from.i, box, slot: to.i })
            else if (from.zone === 'box') void act(view.party[to.i] ? { type: 'deposit', partyIndex: to.i, box, slot: from.i } : { type: 'withdraw', box, slot: from.i })
          }}
          onClose={onClose}
        />
      </div>
    )
  }
  const count = slots.filter(Boolean).length
  const arrow = (delta: number, label: string) => (
    <button type="button" tabIndex={-1} className={PC_BTN} onClick={() => void act({ type: 'show', box: (box + delta + view.names.length) % view.names.length })}>
      {label}
    </button>
  )
  const action = (label: string, run: () => void) => (
    <button type="button" tabIndex={-1} className={`${PC_BTN} !bg-slate-900 flex-1 !px-2`} onClick={run}>
      {label}
    </button>
  )
  const footer = (
    <div className="flex flex-col gap-1.5 text-[14px]">
      {view.message && <span className="text-red-400">{view.message}</span>}
      {note && <span className="text-[var(--accent)]">{note}</span>}
      {selected && chosen ? (
        <>
          <span className="text-slate-400">
            {tr(`${chosen.name} : clique une place pour le déplacer (Échap : annuler).`, `${chosen.name}: click a spot to move it (Esc: cancel).`)}
          </span>
          <div className="flex gap-1.5">
            {selected.kind === 'party' ? (
              action(tr('Déposer', 'Deposit'), () => void act({ type: 'deposit', partyIndex: selected.index, box }))
            ) : !chosen.dead ? (
              action(tr('Retirer', 'Withdraw'), () => void act({ type: 'withdraw', box, slot: selected.slot }))
            ) : (view.revivesLeft ?? 0) > 0 ? (
              action(tr(`Ressusciter (${view.revivesLeft})`, `Revive (${view.revivesLeft})`), () => void act({ type: 'revive', box, slot: selected.slot }))
            ) : null}
            {action(tr('Évoluer', 'Evolve'), () => void tryEvolve(chosen.uid))}
            {selected.kind === 'box' &&
              action(tr('Relâcher', 'Release'), () => {
                if (window.confirm(tr(`Relâcher ${chosen.name} ? C'est définitif.`, `Release ${chosen.name}? This is permanent.`))) void act({ type: 'release', box, slot: selected.slot })
              })}
          </div>
        </>
      ) : (
        <span className="text-slate-400">
          {tr('Clique un {#Mon}, puis une place. Clavier : flèches/ZQSD, Entrée, PageHaut/PageBas = boîte, Suppr = relâcher.', 'Click a {#Mon}, then a spot. Keyboard: arrows/WASD, Enter, PageUp/PageDown = box, Delete = release.')}
        </span>
      )}
    </div>
  )

  return (
    <div className="absolute inset-0 z-20 bg-black/70">
      {evo && (
        <EvolutionScreen
          evo={evo}
          onDone={(evolved, message) => {
            setEvo(null)
            setNote(evolved ? message : '')
            void act({ type: 'show', box })
          }}
        />
      )}
      <PcFrame width={1840} height={624} tall={PC_TALL}>
        <header className="flex h-[46px] shrink-0 items-center gap-5 group-data-tall/pc:h-[106px] group-data-tall/pc:flex-wrap group-data-tall/pc:gap-y-3">
          <h2 className="w-[338px] shrink-0 text-[28px] font-semibold">PC</h2>
          <div className="flex items-center gap-2">
            {arrow(-1, '◀')}
            <div className="flex w-[240px] items-baseline justify-center gap-2">
              {renaming === null ? (
                <button type="button" tabIndex={-1} className="text-[21px] font-semibold hover:text-[var(--accent)]" title={tr('Cliquer pour renommer', 'Click to rename')} onClick={() => setRenaming(view.names[box])}>
                  {view.names[box]}
                </button>
              ) : (
                <input
                  autoFocus
                  maxLength={8}
                  value={renaming}
                  onChange={(e) => setRenaming(e.target.value)}
                  onBlur={rename}
                  onKeyDown={(e) => {
                    e.stopPropagation()
                    if (e.key === 'Enter') rename()
                    else if (e.key === 'Escape') setRenaming(null)
                  }}
                  className="w-32 rounded-lg bg-slate-800 px-2 text-[19px] outline-none"
                />
              )}
              <span className="text-[15px] text-slate-400">
                {box + 1}/{view.names.length} · {count}/{BOX_SIZE}
              </span>
            </div>
            {arrow(1, '▶')}
            {walls && (
              <button type="button" tabIndex={-1} className={PC_BTN} onClick={nextWall}>
                {tr('Fond', 'Wallpaper')}
              </button>
            )}
          </div>
          <SortBar active={sortKey} all={sortAll} onSort={sort} onToggleAll={() => setSortAll((v) => !v)} />
          {onSeals && (
            <button type="button" tabIndex={-1} onClick={() => void openSeals()} className={`${PC_BTN} ml-auto`}>
              {tr('Capsules (C)', 'Capsules (C)')}
            </button>
          )}
          <button type="button" tabIndex={-1} onClick={onClose} className={`${PC_BTN} ${onSeals ? '' : 'ml-auto'}`}>
            {tr('Fermer (Échap)', 'Close (Esc)')}
          </button>
        </header>

        <div className="grid h-[520px] shrink-0 grid-cols-[338px_1fr_430px] gap-4 group-data-tall/pc:h-[1010px] group-data-tall/pc:grid-cols-[338px_1fr] group-data-tall/pc:grid-rows-[520px_1fr] group-data-tall/pc:[&>aside]:col-span-2">
          <div
            className="grid min-h-0 grid-rows-6 gap-2"
            onDragOver={(e) => {
              if (drag?.kind === 'box') e.preventDefault()
            }}
            onDrop={(e) => {
              e.preventDefault()
              dropOnParty()
            }}
          >
            {Array.from({ length: PARTY_MAX }, (_, i) => {
              const mon = view.party[i]
              return (
                <PcCell
                  key={mon?.uid ?? i}
                  team
                  mon={cell(mon)}
                  selected={selected?.kind === 'party' && selected.index === i}
                  cursor={cursor.zone === 'party' && cursor.i === i}
                  draggable={Boolean(mon)}
                  onClick={() => mon && setSelected({ kind: 'party', index: i })}
                  onDragStart={(e) => {
                    e.dataTransfer.effectAllowed = 'move'
                    e.dataTransfer.setData('text/plain', mon?.uid ?? '')
                    setDrag({ kind: 'party', index: i })
                  }}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault()
                    e.stopPropagation()
                    dropOnParty(mon ? i : undefined)
                  }}
                  onMouseEnter={() => setHover({ kind: 'party', index: i })}
                  onMouseLeave={() => setHover(null)}
                />
              )
            })}
          </div>

          <div
            className={`grid min-h-0 grid-cols-6 grid-rows-5 gap-2 ${wall ? 'rounded-xl p-2 [&>*]:!bg-slate-900/50' : ''}`}
            style={wall ? { backgroundImage: `url(${wall.url})`, backgroundSize: '100% 100%', imageRendering: 'pixelated' } : undefined}
          >
            {slots.slice(0, BOX_SIZE).map((mon, slot) => (
              <PcCell
                key={slot}
                mon={cell(mon)}
                selected={selected?.kind === 'box' && selected.slot === slot}
                cursor={cursor.zone === 'box' && cursor.i === slot}
                draggable={Boolean(mon)}
                onClick={() => clickSlot(slot)}
                onDragStart={(e) => {
                  e.dataTransfer.effectAllowed = 'move'
                  e.dataTransfer.setData('text/plain', mon?.uid ?? '')
                  setDrag({ kind: 'box', slot })
                }}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault()
                  e.stopPropagation()
                  dropOnSlot(slot)
                }}
                onMouseEnter={() => setHover({ kind: 'box', slot })}
                onMouseLeave={() => setHover(null)}
              />
            ))}
          </div>

          <PcSummary mon={previewed?.detail} footer={footer} />
        </div>
      </PcFrame>
    </div>
  )
}
