import { useEffect, useMemo, useState, type ReactElement } from 'react'
import { audio } from '../audio'
import { advance } from './dialogBus'
import ChoiceBox from './ChoiceBox'
import { isConfirmKey, menuDirection } from './menuNav'

interface Ask {
  options: string[]
  onMove?: (i: number) => void
  resolve: (i: number) => void
}

interface ChooseOpts {
  start?: number // ligne du curseur à l'ouverture (0 sinon)
  onMove?: (i: number) => void // curseur déplacé (flèches ou souris), avant toute validation
}

export interface IntroPrompts {
  choose: (options: string[], opts?: ChooseOpts) => Promise<number> // menu (flèches + Entrée), renvoie le numéro choisi
  askName: (title: string, def: string) => Promise<string> // saisie d'un nom (10 lettres au plus)
  view: ReactElement // menus et saisie à poser dans l'écran du discours
}

// Menus et saisie de nom des discours d'ouverture (Prof. Chen, Prof. Seko) ; la touche Valider (Entrée, Espace,
// Interagir...) fait aussi avancer le texte quand aucun menu n'est ouvert. Menus : flèches, WASD, ZQSD (menuNav).
// stageW = largeur de l'écran du discours en pixels de la console (conteneur CSS « inline-size »).
export function useIntroPrompts(stageW = 240): IntroPrompts {
  const [ask, setAsk] = useState<Ask | null>(null)
  const [nameBox, setNameBox] = useState<{ title: string; resolve: (v: string) => void } | null>(null)
  const [nameValue, setNameValue] = useState('')
  const [cursor, setCursor] = useState(0)

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (!e.repeat && isConfirmKey(e.keyCode) && !ask && !nameBox) advance(e.timeStamp)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [ask, nameBox])

  useEffect(() => {
    if (!ask) return
    const onKey = (e: KeyboardEvent): void => {
      const dir = menuDirection(e.keyCode)
      if (dir === 'up' || dir === 'left') setCursor((c) => (c + ask.options.length - 1) % ask.options.length)
      else if (dir === 'down' || dir === 'right') setCursor((c) => (c + 1) % ask.options.length)
      else if (isConfirmKey(e.keyCode)) setCursor((c) => (ask.resolve(c), c))
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [ask])

  useEffect(() => ask?.onMove?.(cursor), [ask, cursor])

  const fns = useMemo(
    () => ({
      choose: (options: string[], { start = 0, onMove }: ChooseOpts = {}): Promise<number> =>
        new Promise<number>((resolve) => {
          setCursor(start)
          setAsk({
            options,
            onMove,
            resolve: (i) => {
              setAsk(null)
              audio.se('select')
              resolve(i)
            }
          })
        }),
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
        <div className="absolute left-[3%] top-[5%] z-20">
          <ChoiceBox options={ask.options} cursor={cursor} onHover={setCursor} onPick={(i) => ask.resolve(i)} unit={`calc(100cqw / ${stageW})`} />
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
