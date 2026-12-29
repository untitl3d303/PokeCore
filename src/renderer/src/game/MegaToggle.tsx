import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { BRACELET_NUM } from '@shared/mega'
import { tr } from '@shared/lang/tr'

// Bouton « Méga » du choix d'attaque (à nous : la mise en page d'Ultra-Soleil n'est pas lue ; icône du bracelet de sa ROM).
// Posé au-dessus de la boîte de combat, quel que soit son habillage. Touches M ou Tab (manette : bouton Select).

let icon: Promise<string | null> | null = null

export default function MegaToggle({ on, onToggle, slot, right }: { on: boolean; onToggle: () => void; slot?: HTMLElement | null; right?: boolean }) {
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    void (icon ??= window.api.getItemIcon(BRACELET_NUM)).then(setUrl)
  }, [])
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.code !== 'KeyM' && e.key !== 'Tab') return
      e.preventDefault()
      if (!e.repeat) onToggle()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })
  const button = (
    <button
      type="button"
      tabIndex={-1}
      data-mega={on ? 'on' : 'off'}
      aria-pressed={on}
      onClick={(e) => {
        e.currentTarget.blur()
        onToggle()
      }}
      className={`pointer-events-auto flex items-center gap-1 rounded-full border-2 py-0.5 pl-1 pr-3 text-sm font-bold shadow-lg ${on ? 'border-fuchsia-200 bg-fuchsia-500 text-slate-950' : 'border-fuchsia-400 bg-slate-950/90 text-fuchsia-200'}`}
    >
      {url && <img src={url} alt="" className="h-6 w-6" style={{ imageRendering: 'pixelated' }} />}
      {tr('Méga', 'Mega')} <span className="text-xs font-normal opacity-70">M</span>
    </button>
  )
  if (!slot) return <div className="mt-2 flex">{button}</div>
  return createPortal(<div className={`pointer-events-none absolute bottom-full mb-1 flex ${right ? 'right-0' : 'left-1'}`}>{button}</div>, slot)
}
