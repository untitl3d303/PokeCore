import { useEffect, useState } from 'react'
import {
  ACTIONS,
  PRESETS,
  getBindings,
  saveBindings,
  type Action,
  type Bindings
} from '../game/controls'
import PadSection from './PadSection'
import { tr } from '@shared/lang/tr'

const MODIFIERS = new Set(['Shift', 'Control', 'Alt', 'Meta', 'AltGraph', 'CapsLock'])

function labelOf(e: KeyboardEvent): string {
  if (e.key === ' ') return tr('Espace', 'Space')
  if (e.key.length === 1) return e.key.toUpperCase()
  return e.key
}

interface Props {
  onClose?: () => void // Échap ferme les Paramètres (géré par leur navigation clavier)
}

// Onglet « Touches » des paramètres.
export default function KeysTab(_props: Props) {
  const [binds, setBinds] = useState<Bindings>(getBindings)
  const [listening, setListening] = useState<Action | null>(null)
  const [hint, setHint] = useState('')

  useEffect(() => {
    saveBindings(binds)
  }, [binds])

  // En attente d'une touche : on capture tout le clavier (Échap = annuler). Sinon, la navigation des Paramètres
  // s'occupe des flèches, d'Entrée et de Échap (fermer).
  useEffect(() => {
    if (!listening) return
    const onKey = (e: KeyboardEvent): void => {
      if (!e.isTrusted) return // touche simulée par la manette : pas une touche du clavier
      e.preventDefault()
      e.stopPropagation()
      if (e.key === 'Escape') {
        setListening(null)
        return
      }
      if (MODIFIERS.has(e.key)) return
      if ((import.meta.env.DEV && e.key === 'F3') || e.key === 'Enter') {
        setHint(tr('Cette touche est réservée (Entrée = interagir).', 'This key is reserved (Enter = interact).'))
        return
      }
      const next = { code: e.keyCode, label: labelOf(e) }
      setBinds((prev) => {
        const clash = ACTIONS.find(
          ({ action }) => action !== listening && prev[action].code === next.code
        )
        const updated: Bindings = { ...prev, [listening]: next }
        if (clash) updated[clash.action] = prev[listening]
        return updated
      })
      setHint('')
      setListening(null)
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [listening])

  const apply = (p: Bindings): void => {
    setBinds({ ...p })
    setListening(null)
    setHint('')
  }

  return (
    <div>
        <div className="mb-4 flex gap-2">
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur()
              apply(PRESETS.azerty)
            }}
            className="flex-1 rounded-lg bg-slate-700 px-3 py-1 text-sm hover:bg-slate-600"
          >
            AZERTY (ZQSD)
          </button>
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur()
              apply(PRESETS.qwerty)
            }}
            className="flex-1 rounded-lg bg-slate-700 px-3 py-1 text-sm hover:bg-slate-600"
          >
            QWERTY (WASD)
          </button>
        </div>
        <ul className="space-y-2">
          {ACTIONS.map(({ action, label }) => (
            <li key={action} className="flex items-center justify-between text-sm">
              <span>{label}</span>
              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur()
                  setHint('')
                  setListening(action)
                }}
                className="w-40 rounded-lg bg-slate-700 px-3 py-1 hover:bg-slate-600"
              >
                {listening === action ? tr('Appuie sur une touche…', 'Press a key…') : binds[action].label}
              </button>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-xs text-slate-400">
          {tr(
            'Les flèches marchent toujours, et Entrée interagit aussi. Dans les menus, flèches, WASD et ZQSD marchent toujours. Échap : annuler ou fermer.',
            'Arrow keys always work, and Enter interacts too. In menus, arrows, WASD and ZQSD always work. Esc: cancel or close.'
          )}
        </p>
        {hint && <p className="mt-2 text-xs text-amber-300">{hint}</p>}
        <PadSection />
    </div>
  )
}
