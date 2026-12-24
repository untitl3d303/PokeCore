import { useSyncExternalStore } from 'react'
import { getMinimap, saveMinimap, subscribeDisplay } from '../settings/displayStore'

// Case à cocher « Minimap » de l'onglet Carte, juste au-dessus de « Fermer ».
export default function MiniMapToggle() {
  const on = useSyncExternalStore(subscribeDisplay, getMinimap)
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={on}
      tabIndex={-1}
      className="mm-ck"
      onMouseDown={(e) => e.preventDefault()}
      onClick={() => saveMinimap(!on)}
    >
      <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
        <rect x="1" y="1" width="12" height="12" />
        {on && <path d="M3.5 7.2L6 9.7L10.5 4.5" />}
      </svg>
      Minimap
    </button>
  )
}
