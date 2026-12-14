import { useEffect, useState } from 'react'
import { isBackKey } from './controls'
import { isConfirmKey, menuDirection, moveCursor } from './menuNav'
import { BOX_SIZE, type PcAction, type PcMonView, type PcView } from '@shared/pcStorage'
import MenuFrame from './MenuFrame'
import EvolutionScreen from './EvolutionScreen'
import type { EvoInfo } from '@shared/evolution'
import { MonSprite, MonSummary } from './MonSummary'
import { tr } from '@shared/lang/tr'

function Preview({ mon }: { mon: PcMonView | null | undefined }) {
  if (!mon) return <div className="text-sm text-slate-500">{tr('Survole ou choisis un {#Mon} pour voir son résumé.', 'Hover over or pick a {#Mon} to see its summary.')}</div>
  if (mon.detail) return <MonSummary mon={mon.detail} />
  return (
    <div className="text-center text-sm font-semibold">
      {mon.name} {tr('N.', 'Lv.')}{mon.level}
    </div>
  )
}

interface Props {
  onClose: () => void
}

const BOX_COLS = 6
const BOX_ROWS = BOX_SIZE / BOX_COLS

type DragSource = { kind: 'party'; index: number } | { kind: 'box'; slot: number }
type Selection = { kind: 'party'; index: number } | { kind: 'box'; slot: number } | null

function MonCell({
  mon,
  selected,
  onClick,
  cursor,
  onDragStart,
  onDropHere,
  onHover
}: {
  mon: PcMonView | null
  selected: boolean
  onClick: () => void
  cursor?: boolean
  onDragStart?: () => void
  onDropHere?: () => void
  onHover?: (hover: boolean) => void
}) {
  return (
    <button
      type="button"
      tabIndex={-1}
      draggable={Boolean(mon)}
      onDragStart={(e) => {
        e.dataTransfer.effectAllowed = 'move'
        e.dataTransfer.setData('text/plain', mon?.uid ?? '')
        onDragStart?.()
      }}
      onDragOver={(e) => {
        if (onDropHere) e.preventDefault()
      }}
      onDrop={(e) => {
        e.preventDefault()
        e.stopPropagation()
        onDropHere?.()
      }}
      onMouseEnter={() => onHover?.(true)}
      onMouseLeave={() => onHover?.(false)}
      onClick={(e) => {
        e.currentTarget.blur()
        onClick()
      }}
      className={`flex h-14 items-center justify-center gap-1 rounded-xl border-2 px-1 text-xs ${
        selected ? 'border-[var(--accent)] bg-slate-700' : 'border-transparent bg-slate-800/60 hover:bg-slate-800'
      } ${cursor ? 'ring-2 ring-sky-400' : ''}`}
    >
      {mon ? (
        <>
          <MonSprite dex={mon.dex} egg={mon.egg} shiny={mon.shiny} className={`h-11 w-11 shrink-0 ${mon.dead ? 'opacity-40 grayscale' : ''}`} />
          <span className="flex min-w-0 flex-col items-start">
          <span className={`max-w-full truncate font-semibold ${mon.shiny ? 'text-[var(--accent)]' : 'text-slate-100'}`}>
            {mon.shiny ? '★ ' : ''}
            {mon.name}
          </span>
          <span className="text-slate-400">
            {mon.egg ? '' : <>{tr('N.', 'Lv.')}{mon.level}</>}
            {mon.dead ? tr(' · Mort', ' · Dead') : mon.hp <= 0 ? tr(' · K.O.', ' · Fainted') : ''}
          </span>
          </span>
        </>
      ) : (
        <span className="text-slate-600">—</span>
      )}
    </button>
  )
}

export default function PcScreen({ onClose }: Props) {
  const [view, setView] = useState<PcView | null>(null)
  const [selected, setSelected] = useState<Selection>(null)
  const [cursor, setCursor] = useState<{ zone: 'party' | 'box'; i: number }>({ zone: 'box', i: 0 })
  const [evo, setEvo] = useState<EvoInfo | null>(null)
  const [note, setNote] = useState('')
  const [drag, setDrag] = useState<DragSource | null>(null)
  const [hover, setHover] = useState<Selection>(null)

  async function tryEvolve(uid: string): Promise<void> {
    const e = await window.api.evoCheck(uid)
    if (e) setEvo(e)
    else setNote(tr("Il ne peut pas évoluer pour l'instant.", "It can't evolve right now."))
  }

  useEffect(() => {
    void window.api.getPc().then(setView)
  }, [])

  async function act(action: PcAction): Promise<void> {
    const next = await window.api.pcAct(action)
    setView(next)
    if (action.type !== 'show') setSelected(null)
  }

  const box = view?.current ?? 0
  const slots = view?.boxes[box] ?? []
  const chosen =
    !view ? null : selected?.kind === 'party' ? view.party[selected.index] : selected?.kind === 'box' ? slots[selected.slot] : null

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
  const previewed = hover?.kind === 'party' ? view?.party[hover.index] : hover?.kind === 'box' ? slots[hover.slot] : chosen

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
      if (isBackKey(e)) {
        if (selected) setSelected(null)
        else onClose()
        return
      }
      if (!view) return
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
  const btn = 'rounded-xl bg-slate-700 px-3 py-1 text-sm text-slate-100 hover:bg-slate-600 disabled:opacity-40'

  return (
    <MenuFrame>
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
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">{tr('PC — stockage des {#Mon}', 'PC — {#Mon} Storage')}</h2>
        <button type="button" tabIndex={-1} onClick={onClose} className={btn}>
          {tr('Fermer (Échap)', 'Close (Esc)')}
        </button>
      </div>

      <div className="flex min-h-0 flex-1 gap-4">
        <div
          className="flex w-44 shrink-0 flex-col gap-2"
          onDragOver={(e) => {
            if (drag?.kind === 'box') e.preventDefault()
          }}
          onDrop={(e) => {
            e.preventDefault()
            dropOnParty()
          }}
        >
          <h3 className="text-sm text-slate-400">{tr('Équipe', 'Team')} ({view.party.length}/6)</h3>
          {view.party.map((mon, i) => (
            <MonCell
              key={mon.uid}
              mon={mon}
              selected={selected?.kind === 'party' && selected.index === i}
              cursor={cursor.zone === 'party' && cursor.i === i}
              onClick={() => setSelected({ kind: 'party', index: i })}
              onDragStart={() => setDrag({ kind: 'party', index: i })}
              onDropHere={() => dropOnParty(i)}
              onHover={(h) => setHover(h ? { kind: 'party', index: i } : null)}
            />
          ))}
        </div>

        <div className="flex flex-1 flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <button type="button" tabIndex={-1} className={btn} onClick={() => void act({ type: 'show', box: (box + view.names.length - 1) % view.names.length })}>
              ◀
            </button>
            <button
              type="button"
              tabIndex={-1}
              className="font-semibold hover:text-[var(--accent)]"
              title={tr('Cliquer pour renommer', 'Click to rename')}
              onClick={() => {
                const name = window.prompt(tr('Nom de la boîte (8 lettres max) :', 'Box name (8 letters max):'), view.names[box])
                if (name) void act({ type: 'rename', box, name })
              }}
            >
              {view.names[box]} ({box + 1}/{view.names.length})
            </button>
            <button type="button" tabIndex={-1} className={btn} onClick={() => void act({ type: 'show', box: (box + 1) % view.names.length })}>
              ▶
            </button>
          </div>
          <div className="grid grid-cols-6 gap-1">
            {slots.slice(0, BOX_SIZE).map((mon, slot) => (
              <MonCell key={slot} mon={mon} cursor={cursor.zone === 'box' && cursor.i === slot} selected={selected?.kind === 'box' && selected.slot === slot} onClick={() => clickSlot(slot)}
                onDragStart={() => setDrag({ kind: 'box', slot })}
                onDropHere={() => dropOnSlot(slot)}
                onHover={(h) => setHover(h ? { kind: 'box', slot } : null)}
              />
            ))}
          </div>
        </div>

        <div className="w-56 shrink-0 overflow-y-auto rounded-xl bg-slate-800/60 p-2">
          <Preview mon={previewed} />
        </div>
      </div>

      <div className="flex min-h-9 items-center gap-2">
        {selected?.kind === 'party' && chosen && (
          <>
            <button type="button" tabIndex={-1} className={btn} onClick={() => void act({ type: 'deposit', partyIndex: selected.index, box })}>
              {tr(`Déposer ${chosen.name} dans cette boîte`, `Deposit ${chosen.name} in this box`)}
            </button>
            <button type="button" tabIndex={-1} className={btn} onClick={() => void tryEvolve(chosen.uid)}>
              {tr('Évoluer', 'Evolve')}
            </button>
          </>
        )}
        {selected?.kind === 'box' && chosen && (
          <>
            {chosen.dead ? (
              (view.revivesLeft ?? 0) > 0 && (
                <button type="button" tabIndex={-1} className={btn} onClick={() => void act({ type: 'revive', box, slot: selected.slot })}>
                  {tr(`Ressusciter ${chosen.name} (${view.revivesLeft} restante${(view.revivesLeft ?? 0) > 1 ? 's' : ''})`, `Revive ${chosen.name} (${view.revivesLeft} left)`)}
                </button>
              )
            ) : (
              <button type="button" tabIndex={-1} className={btn} onClick={() => void act({ type: 'withdraw', box, slot: selected.slot })}>
                {tr(`Retirer ${chosen.name}`, `Withdraw ${chosen.name}`)}
              </button>
            )}
            <button type="button" tabIndex={-1} className={btn} onClick={() => void tryEvolve(chosen.uid)}>
              {tr('Évoluer', 'Evolve')}
            </button>
            <button
              type="button"
              tabIndex={-1}
              className={btn}
              onClick={() => {
                if (window.confirm(tr(`Relâcher ${chosen.name} ? C'est définitif.`, `Release ${chosen.name}? This is permanent.`))) void act({ type: 'release', box, slot: selected.slot })
              }}
            >
              {tr('Relâcher', 'Release')}
            </button>
          </>
        )}
        {!selected && <span className="text-sm text-slate-400">{tr('Choisis un {#Mon}, puis une place. Clavier : flèches/ZQSD/WASD, Entrée, Échap, PageHaut/PageBas = boîte, Suppr = relâcher.', 'Pick a {#Mon}, then a spot. Keyboard: arrows/WASD, Enter, Esc, PageUp/PageDown = box, Delete = release.')}</span>}
        {view.message && <span className="text-sm text-red-400">{view.message}</span>}
        {note && <span className="text-sm text-[var(--accent)]">{note}</span>}
      </div>
    </MenuFrame>
  )
}
