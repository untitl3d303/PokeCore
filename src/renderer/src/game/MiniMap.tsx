import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import type { MiniMapRoads, MiniMapSpot } from '@shared/miniMap'
import { getMinimap, saveMinimap, subscribeDisplay } from '../settings/displayStore'
import { tr } from '@shared/lang/tr'
import MiniMapDrawing from './MiniMapDrawing'

export interface MiniMapWho {
  id: string // « me » ou le nom d'un ami
  group: number
  index: number
  x: number
  y: number
  color: string
}

const REFRESH_MS = 500
const known = new Map<string, MiniMapRoads>() // routes déjà reçues : affichage immédiat au retour d'un menu

interface View {
  key: string
  spots: MiniMapSpot[]
  colors: Record<string, string>
}

// Minimap en haut à droite : relit la place des joueurs deux fois par seconde, sans redessiner le reste du jeu.
export default function MiniMap({ getWho }: { getWho: () => MiniMapWho[] }) {
  const on = useSyncExternalStore(subscribeDisplay, getMinimap)
  const [view, setView] = useState<View | null>(null)
  const who = useRef(getWho)
  who.current = getWho

  useEffect(() => {
    if (!on) return
    let alive = true
    let busy = false
    let last = ''
    const read = async (): Promise<void> => {
      const list = who.current()
      const now = JSON.stringify(list)
      if (busy || list.length === 0 || now === last) return
      busy = true
      try {
        const place = await window.api.miniMapPlace(list.map(({ color: _, ...p }) => p))
        if (!place) return
        if (!known.has(place.key)) {
          const roads = await window.api.miniMapRoads(place.key)
          if (!roads) return
          known.set(place.key, roads)
        }
        last = now
        if (alive) setView({ key: place.key, spots: place.spots, colors: Object.fromEntries(list.map((p) => [p.id, p.color])) })
      } catch {
        // lecture ratée : nouvel essai au tour suivant
      } finally {
        busy = false
      }
    }
    void read()
    const timer = setInterval(() => void read(), REFRESH_MS)
    return () => {
      alive = false
      clearInterval(timer)
    }
  }, [on])

  const roads = view && known.get(view.key)
  if (!on || !view || !roads) return null
  return (
    <div className="mm">
      <MiniMapDrawing roads={roads} spots={view.spots} colors={view.colors} />
      <button
        type="button"
        tabIndex={-1}
        className="mm-x"
        title={tr('Fermer la Minimap (onglet Carte pour la remettre)', 'Close the Minimap (Map tab to bring it back)')}
        onMouseDown={(e) => e.preventDefault()} // le clavier reste au jeu
        onClick={(e) => {
          e.currentTarget.blur()
          saveMinimap(false)
        }}
      >
        <svg width="18" height="18" viewBox="0 0 18 18">
          <path d="M2.9 2.9L15.1 15.1M15.1 2.9L2.9 15.1" stroke="#15181d" strokeWidth="3.4" strokeLinecap="butt" />
          <path d="M3.6 3.6L14.4 14.4M14.4 3.6L3.6 14.4" stroke="#c4c9d1" strokeWidth="1.5" strokeLinecap="butt" />
        </svg>
      </button>
    </div>
  )
}
