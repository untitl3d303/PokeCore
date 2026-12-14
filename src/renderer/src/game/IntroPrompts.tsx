import { useEffect, useMemo, useState, type ReactElement } from 'react'
import { audio } from '../audio'
import { advance } from './dialogBus'

interface Ask {
  options: string[]
  resolve: (i: number) => void
}

export interface IntroPrompts {
  choose: (options: string[]) => Promise<number> // menu (flèches + Entrée), renvoie le numéro choisi
  askName: (title: string, def: string) => Promise<string> // saisie d'un nom (10 lettres au plus)
  view: ReactElement // menus et saisie à poser dans l'écran du discours
}

// Menus et saisie de nom des discours d'ouverture (Prof. Chen, Prof. Seko) ; Entrée / Espace / Z font aussi
// avancer le texte quand aucun menu n'est ouvert.
export function useIntroPrompts(): IntroPrompts {
  const [ask, setAsk] = useState<Ask | null>(null)
  const [nameBox, setNameBox] = useState<{ title: string; resolve: (v: string) => void } | null>(null)
  const [nameValue, setNameValue] = useState('')
  const [cursor, setCursor] = useState(0)

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if ((e.key === 'Enter' || e.key === ' ' || e.key.toLowerCase() === 'z') && !ask && !nameBox) advance()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [ask, nameBox])

  useEffect(() => {
    if (!ask) return
    setCursor(0)
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'ArrowUp') setCursor((c) => (c + ask.options.length - 1) % ask.options.length)
      else if (e.key === 'ArrowDown') setCursor((c) => (c + 1) % ask.options.length)
      else if (e.key === 'Enter' || e.key === ' ' || e.key.toLowerCase() === 'z') setCursor((c) => (ask.resolve(c), c))
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [ask])

  const fns = useMemo(
    () => ({
      choose: (options: string[]): Promise<number> =>
        new Promise<number>((resolve) =>
          setAsk({
            options,
            resolve: (i) => {
              setAsk(null)
              audio.se('select')
              resolve(i)
            }
          })
        ),
      askName: (title: string, def: string): Promise<string> =>
        new Promise<string>((resolve) => {
          setNameValue(def)
          setNameBox({
            title,
            resolve: (v) => {
              setNameBox(null)
              resolve(v.trim().slice(0, 10) || def)
            }
          })
        })
    }),
    []
  )

  const view = (
    <>
      {ask && (
        <div className="absolute left-[3%] top-[5%] z-20 min-w-[30%] rounded-lg border-4 border-slate-700 bg-white px-2 py-1 text-slate-900 shadow-xl">
          {ask.options.map((o, i) => (
            <button
              key={o + i}
              type="button"
              tabIndex={-1}
              onMouseEnter={() => setCursor(i)}
              onClick={() => ask.resolve(i)}
              className={`block w-full rounded px-2 py-1 text-left text-sm font-bold ${cursor === i ? 'bg-[var(--accent)] text-white' : 'hover:bg-slate-100'}`}
            >
              {cursor === i ? '▶ ' : '  '}
              {o}
            </button>
          ))}
        </div>
      )}
      {nameBox && (
        <div className="absolute inset-x-[20%] top-[26%] z-50 rounded-lg border-4 border-slate-700 bg-white p-3 text-slate-900 shadow-xl">
          <p className="mb-2 text-sm font-semibold">{nameBox.title}</p>
          <input
            autoFocus
            value={nameValue}
            maxLength={10}
            onChange={(e) => setNameValue(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') nameBox.resolve(nameValue)
            }}
            className="w-full rounded border-2 border-slate-400 px-2 py-1 text-lg font-bold outline-none focus:border-[var(--accent)]"
          />
          <button
            type="button"
            tabIndex={-1}
            onClick={() => nameBox.resolve(nameValue)}
            className="mt-2 rounded bg-[var(--accent)] px-3 py-1 text-sm font-bold text-white"
          >
            OK
          </button>
        </div>
      )}
    </>
  )
  return { ...fns, view }
}
