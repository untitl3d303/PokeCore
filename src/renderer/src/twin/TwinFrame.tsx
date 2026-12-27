import React, { useSyncExternalStore } from 'react'
import { tr } from '@shared/lang/tr'
import { getTwin, subscribeTwin } from './twinState'
import '../assets/twin.css'

// Solo x2 : la partie qui se joue a un cadre lumineux, l'autre est assombrie et rappelle la touche. En duo : rien.
export default function TwinFrame(): React.JSX.Element | null {
  const s = useSyncExternalStore(subscribeTwin, getTwin)
  if (s?.mode !== 'solo') return null
  if (s.active === s.part) return <div className="twin-edge" />
  return (
    <div className="twin-off">
      <div className="twin-chip">
        <span className="twin-key">{s.switchKey}</span>
        {tr('jouer cette partie', 'play this game')}
      </div>
    </div>
  )
}
