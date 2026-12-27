import { useEffect, useRef, useState } from 'react'
import { audio } from '../audio'
import { isBackKey } from './controls'
import { isConfirmKey, menuDirection } from './menuNav'

// Boutons d'une fenêtre posée sur un combat (abandon, résultat) : flèches, valider et retour, donc la manette aussi.
// Les touches s'arrêtent ici : le menu du combat, derrière, ne bouge pas.
export interface KeyButton {
  label: string
  className: string
  run: () => void
}

// `calm` : fenêtre ouverte sans que le joueur l'ait demandée (invitation...) ; ses appuis sont ignorés un court instant.
const CALM_MS = 400

export default function KeyButtons({ items, start = 0, onBack, calm }: { items: KeyButton[]; start?: number; onBack: () => void; calm?: boolean }) {
  const [cursor, setCursor] = useState(start)
  const openedAt = useRef(performance.now())
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      const dir = menuDirection(e.keyCode)
      const back = isBackKey(e)
      if (!back && !dir && !isConfirmKey(e.keyCode)) return
      e.preventDefault()
      e.stopImmediatePropagation()
      // côte à côte : haut et bas ne mènent nulle part
      if (dir === 'left' || dir === 'right') setCursor((c) => Math.max(0, Math.min(items.length - 1, c + (dir === 'left' ? -1 : 1))))
      if (dir || e.repeat || (calm && performance.now() - openedAt.current < CALM_MS)) return
      audio.se('select')
      if (back) onBack()
      else items[cursor]?.run()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  })
  return (
    <div className="flex justify-end gap-2">
      {items.map((b, i) => (
        <button key={b.label} type="button" tabIndex={-1} aria-current={i === cursor} onMouseEnter={() => setCursor(i)} onClick={b.run} className={`${b.className} border-2 ${i === cursor ? 'border-white' : 'border-transparent'}`}>
          {b.label}
        </button>
      ))}
    </div>
  )
}
