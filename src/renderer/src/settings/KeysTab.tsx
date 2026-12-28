import { useEffect, useState } from 'react'
import {
  ACTIONS,
  bindingFor,
  CAN_SHARE,
  PRESETS,
  getBindings,
  saveBindings,
  type Action,
  type Bindings
} from '../game/controls'
import PadSection from './PadSection'
import { tr } from '@shared/lang/tr'

// Maj et Ctrl peuvent servir (Courir, B...) ; Alt, Windows, Alt Gr et Verr. Maj restent interdites.
const MODIFIERS = new Set(['Alt', 'Meta', 'AltGraph', 'CapsLock'])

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
      if ((import.meta.env.DEV && ['F3', 'F4', 'F6', 'F7', 'F8', 'F9'].includes(e.key)) || e.key === 'Enter') {
        setHint(tr('Cette touche est réservée (Entrée = interagir).', 'This key is reserved (Enter = interact).'))
        return
      }
      const next = bindingFor(e.keyCode, labelOf(e))
      setBinds((prev) => {
        const shared = (a: Action): boolean => CAN_SHARE.some(([x, y]) => (x === a && y === listening) || (y === a && x === listening))
        const clash = ACTIONS.find(
          ({ action }) => action !== listening && !shared(action) && prev[action].code === next.code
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
            'Les flèches marchent toujours, et Entrée interagit aussi. Dans les menus, flèches, WASD et ZQSD marchent toujours. Échap : annuler ou fermer. Courir et B peuvent avoir la même touche (B court aussi).',
            'Arrow keys always work, and Enter interacts too. In menus, arrows, WASD and ZQSD always work. Esc: cancel or close. Run and B can share a key (B also runs).'
          )}
        </p>
        {hint && <p className="mt-2 text-xs text-amber-300">{hint}</p>}
        <PadSection />
    </div>
  )
}
