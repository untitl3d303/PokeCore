import { useEffect, useState } from 'react'
import { tr } from '@shared/lang/tr'
import { isBackKey } from './controls'
import { isConfirmKey } from './menuNav'

interface Props {
  species: string // nom de l'espèce (affiché)
  initial: string // surnom actuel
  title?: string // autre question que le surnom (nom du rival)
  onDone: (nickname: string | null) => void // null = on garde le nom
}

// Interface à nous pour donner un surnom (le jeu d'origine affichait son propre clavier).
export default function NicknameDialog({ species, initial, title, onDone }: Props) {
  const [value, setValue] = useState(initial)

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') {
        e.preventDefault()
        onDone(null)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onDone])

  return (
    <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/70">
      <div className="w-80 rounded-2xl border-4 border-slate-600 bg-slate-100 p-4 text-slate-900 shadow-2xl">
        <p className="mb-2 font-semibold">{title ?? tr(`Surnom de ${species}`, `Nickname for ${species}`)}</p>
        <input
          autoFocus
          value={value}
          maxLength={10}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => {
            e.stopPropagation()
            // la manette envoie des touches fabriquées (isTrusted faux) : retour et valider n'y sont pas des lettres tapées
            const pad = !e.nativeEvent.isTrusted
            if (e.key === 'Escape' || (pad && isBackKey(e.nativeEvent))) {
              e.preventDefault()
              if (!e.repeat) onDone(null)
            } else if (e.key === 'Enter' || (pad && isConfirmKey(e.keyCode))) {
              e.preventDefault()
              if (!e.repeat) onDone(value.trim() || null)
            }
          }}
          className="w-full rounded border-2 border-slate-400 px-2 py-1 text-lg font-bold outline-none focus:border-[var(--accent)]"
        />
        <div className="mt-3 flex gap-2">
          <button type="button" tabIndex={-1} onClick={() => onDone(value.trim() || null)} className="rounded-lg bg-[var(--accent)] px-3 py-1 font-bold text-slate-950">
            OK
          </button>
          <button type="button" tabIndex={-1} onClick={() => onDone(null)} className="rounded bg-slate-300 px-3 py-1 font-bold">
            {tr('Garder le nom', 'Keep name')}
          </button>
        </div>
        <p className="mt-2 text-xs text-slate-500">{tr('10 lettres maximum · Échap : garder le nom', '10 letters max · Esc: keep name')}</p>
      </div>
    </div>
  )
}
