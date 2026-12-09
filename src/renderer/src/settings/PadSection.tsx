import { useEffect, useState } from 'react'
import { DEFAULT_PAD_MAPPING, PAD_ACTIONS, PAD_BUTTONS, type PadAction, type PadMapping } from '@shared/gamepad'
import { capturePadButton, getPadMapping, getPadStatus, savePadMapping, type PadStatus } from '../input/gamepad'
import { tr } from '@shared/lang/tr'

const labelOf = (a: PadAction): string => PAD_ACTIONS.find((x) => x.action === a)?.label ?? a

// Section « Manette » de l'onglet Touches : manette détectée, boutons appuyés en direct, attribution des boutons.
// Choisir un bouton de la liste, puis appuyer sur le bouton de la manette à lui donner (Échap = annuler).
export default function PadSection() {
  const [st, setSt] = useState<PadStatus>(getPadStatus)
  const [map, setMap] = useState<PadMapping>(getPadMapping)
  const [listening, setListening] = useState<number | null>(null) // bouton dont on change l'action
  const [waitFor, setWaitFor] = useState<PadAction | null>(null) // action à poser sur le prochain bouton appuyé

  useEffect(() => {
    const t = window.setInterval(() => setSt(getPadStatus()), 100)
    return () => window.clearInterval(t)
  }, [])

  const update = (m: PadMapping): void => {
    savePadMapping(m)
    setMap(getPadMapping())
  }

  // « Appuie sur un bouton » : la manette ne joue plus jusqu'à l'appui
  useEffect(() => {
    if (!waitFor) return
    capturePadButton((b) => {
      const next = [...map]
      const old = next.indexOf(waitFor)
      // échange : le bouton qui avait cette action reprend l'ancienne action du bouton choisi
      if (old >= 0 && old !== b && !['up', 'down', 'left', 'right'].includes(waitFor)) next[old] = next[b] ?? 'none'
      next[b] = waitFor
      update(next)
      setWaitFor(null)
    })
    const onKey = (e: KeyboardEvent): void => {
      if (e.isTrusted && e.key === 'Escape') {
        e.preventDefault()
        e.stopPropagation()
        setWaitFor(null)
      }
    }
    window.addEventListener('keydown', onKey, true)
    return () => {
      capturePadButton(null)
      window.removeEventListener('keydown', onKey, true)
    }
  }, [waitFor])

  const name = (i: number): string => {
    const b = PAD_BUTTONS[i]
    return b ? (b.xbox === b.ps ? b.xbox : `${b.xbox} / ${b.ps}`) : tr(`Bouton ${i}`, `Button ${i}`)
  }

  return (
    <div className="mt-6 border-t border-slate-700 pt-4">
      <h3 className="mb-2 text-sm font-semibold">{tr('Manette', 'Controller')}</h3>
      <p className="mb-3 text-xs text-slate-300">
        {st.id ? (
          <>
            {tr('Détectée :', 'Detected:')} <span className="text-emerald-300">{st.id}</span>
            {!st.standard && <span className="text-amber-300"> {tr('(disposition inconnue : vérifie les boutons ci-dessous)', '(unknown layout: check the buttons below)')}</span>}
            {st.count > 1 && <span> · {tr(`${st.count} manettes branchées, la première est utilisée`, `${st.count} controllers connected, the first one is used`)}</span>}
          </>
        ) : (
          tr('Aucune manette détectée : branche-la puis appuie sur un bouton.', 'No controller detected: plug it in, then press a button.')
        )}
      </p>
      <div className="mb-3 flex flex-wrap gap-2">
        {PAD_ACTIONS.filter((a) => a.action !== 'none' && !a.action.startsWith('hot')).map(({ action }) => (
          <button
            key={action}
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur()
              setListening(null)
              setWaitFor(waitFor === action ? null : action)
            }}
            className={`rounded-lg px-2 py-1 text-xs ${waitFor === action ? 'bg-[var(--accent)] text-slate-950' : 'bg-slate-700 hover:bg-slate-600'}`}
          >
            {waitFor === action ? tr('Appuie sur un bouton…', 'Press a button…') : labelOf(action)}
          </button>
        ))}
      </div>
      <ul className="space-y-1">
        {map.map((a, i) => (
          <li key={i} className="flex items-center justify-between text-sm">
            <span className={st.pressed.includes(i) ? 'font-semibold text-emerald-300' : ''}>{name(i)}</span>
            {listening === i ? (
              <select
                autoFocus
                value={a}
                onChange={(e) => {
                  const next = [...map]
                  next[i] = e.target.value as PadAction
                  update(next)
                  setListening(null)
                }}
                onBlur={() => setListening(null)}
                className="w-56 rounded-lg bg-slate-800 px-2 py-1 text-sm"
              >
                {PAD_ACTIONS.map((x) => (
                  <option key={x.action} value={x.action}>
                    {x.label}
                  </option>
                ))}
              </select>
            ) : (
              <button
                type="button"
                tabIndex={-1}
                onClick={() => {
                  setWaitFor(null)
                  setListening(i)
                }}
                className="w-56 rounded-lg bg-slate-700 px-2 py-1 text-left hover:bg-slate-600"
              >
                {labelOf(a)}
              </button>
            )}
          </li>
        ))}
      </ul>
      <button
        type="button"
        tabIndex={-1}
        onClick={(e) => {
          e.currentTarget.blur()
          update([...DEFAULT_PAD_MAPPING])
        }}
        className="mt-3 rounded-lg bg-slate-700 px-3 py-1 text-xs hover:bg-slate-600"
      >
        {tr('Attribution par défaut', 'Default mapping')}
      </button>
      <p className="mt-2 text-xs text-slate-400">
        {tr(
          'Croix ou stick gauche : se déplacer. A : valider / parler. B : annuler / courir. Start : menu. Select : objet enregistré. L / R : raccourcis 1 et 2 sur la carte, boîte précédente / suivante au PC. Dans les menus, la manette marche comme le clavier.',
          'D-pad or left stick: move. A: confirm / talk. B: cancel / run. Start: menu. Select: registered item. L / R: shortcuts 1 and 2 on the map, previous / next Box at the PC. In menus, the controller works like the keyboard.'
        )}
      </p>
    </div>
  )
}
