import { useEffect, useState } from 'react'
import { isBackKey } from './controls'
import { isConfirmKey, menuDirection } from './menuNav'

interface Props {
  options: string[]
  cancelable: boolean
  onPick: (index: number) => void // -1 = annulé (touche B)
}

// Menu de choix des scripts (multichoice) : haut/bas, Entrée/A pour valider, B pour annuler si c'est permis.
export default function ChoiceMenu({ options, cancelable, onPick }: Props) {
  const [sel, setSel] = useState(0)

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (isBackKey(e)) {
        e.preventDefault()
        if (cancelable) onPick(-1)
        return
      }
      const dir = menuDirection(e.keyCode)
      if (dir === 'up' || dir === 'left') {
        e.preventDefault()
        setSel((s) => (s + options.length - 1) % options.length)
      } else if (dir === 'down' || dir === 'right') {
        e.preventDefault()
        setSel((s) => (s + 1) % options.length)
      } else if (isConfirmKey(e.keyCode)) {
        e.preventDefault()
        onPick(sel)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [options.length, cancelable, onPick, sel])

  return (
    <div className="absolute bottom-40 right-6 z-10 flex flex-col gap-1 rounded-xl border-2 border-slate-600 bg-slate-100 p-2 text-slate-900">
      {options.map((o, i) => (
        <button
          key={i}
          type="button"
          tabIndex={-1}
          onMouseEnter={() => setSel(i)}
          onClick={() => onPick(i)}
          className={`rounded px-6 py-1 text-left font-semibold ${i === sel ? 'bg-[var(--accent)] text-white' : 'hover:bg-slate-200'}`}
        >
          ▶ {o}
        </button>
      ))}
    </div>
  )
}
