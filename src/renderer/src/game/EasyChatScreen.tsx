// Écran des mots choisis d'Émeraude : la phrase à compléter, puis le groupe, puis le mot. Titres, consignes, groupes
// et mots lus dans la ROM. Clavier et manette comme les autres menus (la manette envoie des touches), souris aussi.
import { useEffect, useRef, useState } from 'react'
import { EC_EMPTY, isEmptyPhrase, phraseChanged, type ChatRequest } from '@shared/easyChat'
import { tr } from '@shared/lang/tr'
import { isBackKey } from './controls'
import { isConfirmKey, menuDirection, moveCursor } from './menuNav'
import MenuFrame from './MenuFrame'

interface Props {
  request: ChatRequest
  onDone: (words: number[] | null) => void // null = annulé
}

type View = 'phrase' | 'group' | 'word' | 'ok' | 'quit'
const LIST_COLUMNS = 3

export default function EasyChatScreen({ request, onDone }: Props) {
  const [words, setWords] = useState(request.words)
  const [view, setView] = useState<View>('phrase')
  const [cursor, setCursor] = useState(0)
  const [cell, setCell] = useState(0)
  const [group, setGroup] = useState(0)
  const active = useRef<HTMLButtonElement>(null)

  const size = words.length
  const columns = request.columns
  const texts = new Map(request.groups.flatMap((g) => g.words.map((w) => [w.id, w.text] as const)))
  const label = (w: number): string => (w === EC_EMPTY ? '-----' : (texts.get(w) ?? '???'))
  const buttons = [tr('TOUT EFFACER', 'DELETE ALL'), tr('ANNULER', 'CANCEL'), tr('VALIDER', 'OK')]
  const list = view === 'group' ? [tr('Vider la case', 'Empty slot'), ...request.groups.map((g) => g.name)] : [...(request.groups[group]?.words.map((w) => w.text) ?? [])]
  const yesNo = [tr('OUI', 'YES'), tr('NON', 'NO')]

  const go = (v: View, at = 0): void => {
    setView(v)
    setCursor(at)
  }
  const put = (w: number): void => {
    setWords((list) => list.map((x, i) => (i === cell ? w : x)))
    go('phrase', cell)
  }
  const pick = (i: number): void => {
    if (view === 'phrase') {
      if (i < size) {
        setCell(i)
        go('group', 0)
      } else if (i === size) setWords((l) => l.map(() => EC_EMPTY))
      else if (i === size + 1) back()
      else if (!isEmptyPhrase(words)) go('ok')
    } else if (view === 'group') {
      if (i === 0) put(EC_EMPTY)
      else {
        setGroup(i - 1)
        go('word')
      }
    } else if (view === 'word') {
      const w = request.groups[group]?.words[i]
      if (w) put(w.id)
    } else if (view === 'ok') {
      if (i === 0) onDone(words)
      else go('phrase', size + 2)
    } else if (i === 0) onDone(null)
    else go('phrase', size + 1)
  }
  const back = (): void => {
    if (view === 'word') go('group', group + 1)
    else if (view === 'group') go('phrase', cell)
    else if (view === 'ok') go('phrase', size + 2)
    else if (view === 'quit') go('phrase', size + 1)
    else if (phraseChanged(request.words, words)) go('quit', 1)
    else onDone(null)
  }

  const move = (dir: 'up' | 'down' | 'left' | 'right'): number => {
    if (view === 'ok' || view === 'quit') return dir === 'left' || dir === 'up' ? 0 : 1
    if (view !== 'phrase') return moveCursor(cursor, dir, list.length, LIST_COLUMNS)
    // cases en grille, puis une rangée de 3 boutons
    if (cursor >= size) {
      const b = cursor - size
      if (dir === 'up') return size - 1
      return size + Math.max(0, Math.min(2, b + (dir === 'left' ? -1 : dir === 'right' ? 1 : 0)))
    }
    if (dir === 'down' && cursor + columns >= size) return size + 2
    return moveCursor(cursor, dir, size, columns)
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      const dir = menuDirection(e.keyCode)
      if (isBackKey(e)) back()
      else if (dir) setCursor(move(dir))
      else if (isConfirmKey(e.keyCode)) {
        if (!e.repeat) pick(cursor)
      } else return
      e.preventDefault()
      e.stopPropagation()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  })
  useEffect(() => void active.current?.scrollIntoView({ block: 'nearest' }), [cursor, view])

  const button = (i: number, text: string, extra = '', key: string | number = i) => (
    <button
      key={key}
      ref={i === cursor ? active : undefined}
      type="button"
      tabIndex={-1}
      onMouseEnter={() => setCursor(i)}
      onClick={() => pick(i)}
      className={`rounded-lg border px-3 py-1.5 text-center font-semibold ${i === cursor ? 'border-white' : 'border-slate-700'} ${extra}`}
      style={{ background: i === cursor ? 'rgb(var(--hud-rgb) / 0.35)' : 'transparent' }}
    >
      {text}
    </button>
  )
  const grid = (cols: number): React.CSSProperties => ({ display: 'grid', gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, gap: 8 })

  return (
    <MenuFrame z={40} fit>
      <h2 className="text-center text-lg font-bold uppercase tracking-wider">{request.title}</h2>
      <p className="whitespace-pre-line text-center text-sm text-slate-300">{(view === 'ok' ? request.confirm : view === 'quit' ? [tr('Abandonner la saisie ?', 'Quit without saving?')] : request.instructions).join('\n')}</p>
      <div style={grid(columns)}>
        {words.map((w, i) =>
          view === 'phrase' ? (
            button(i, label(w))
          ) : (
            <div key={i} className={`rounded-lg border px-3 py-1.5 text-center font-semibold ${i === cell && view !== 'ok' && view !== 'quit' ? 'border-amber-300' : 'border-slate-700'}`}>
              {label(w)}
            </div>
          )
        )}
      </div>
      {view === 'phrase' && <div style={grid(3)}>{buttons.map((b, i) => button(size + i, b, i === 2 && isEmptyPhrase(words) ? 'opacity-40' : '', b))}</div>}
      {(view === 'ok' || view === 'quit') && <div style={grid(2)}>{yesNo.map((t, i) => button(i, t))}</div>}
      {(view === 'group' || view === 'word') && (
        <div className="min-h-0 overflow-y-auto" style={{ maxHeight: '45cqh' }}>
          <div style={grid(LIST_COLUMNS)}>{list.map((t, i) => button(i, t, 'text-sm'))}</div>
        </div>
      )}
    </MenuFrame>
  )
}
