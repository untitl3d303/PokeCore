import { useEffect, useRef, useState } from 'react'
import { tr } from '@shared/lang/tr'

// Menu du clic droit sur un joueur coop affiché sur la carte (sprite d'un ami, game/ghosts.ts).
//
// CONTRAT (événements window) :
// - ghosts.ts envoie   'pokecoop:player-menu'    detail { peerId: string, x: number, y: number } (x/y = clientX/clientY du clic)
// - « Proposer un échange » : géré ici (prop onTrade -> TradeService.propose).
// - « Proposer un combat »  : envoie SEULEMENT 'pokecoop:propose-battle' detail { peerId: string } ; le module des combats
//   entre joueurs l'écoute (window.addEventListener('pokecoop:propose-battle', ...)).
// peerId = nom d'utilisateur du joueur = clé de la table de présence = destinataire de Transport.send().
export const PLAYER_MENU_EVENT = 'pokecoop:player-menu'
export const PROPOSE_BATTLE_EVENT = 'pokecoop:propose-battle'

export interface PlayerMenuDetail {
  peerId: string
  x: number
  y: number
}

interface Props {
  enabled: boolean // faux pendant un combat, un échange...
  onTrade: (peerId: string) => void
}

export default function PlayerMenu({ enabled, onTrade }: Props) {
  const [at, setAt] = useState<PlayerMenuDetail | null>(null)
  const openedAt = useRef(0)

  useEffect(() => {
    const open = (e: Event): void => {
      const d = (e as CustomEvent<PlayerMenuDetail>).detail
      if (enabled && d && typeof d.peerId === 'string') {
        openedAt.current = performance.now()
        setAt(d)
      }
    }
    window.addEventListener(PLAYER_MENU_EVENT, open)
    return () => window.removeEventListener(PLAYER_MENU_EVENT, open)
  }, [enabled])

  useEffect(() => {
    if (!enabled) setAt(null)
  }, [enabled])

  useEffect(() => {
    if (!at) return
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        setAt(null)
      }
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [at])

  if (!at) return null
  const items: { label: string; run: () => void }[] = [
    { label: tr('Proposer un échange', 'Propose a trade'), run: () => onTrade(at.peerId) },
    { label: tr('Proposer un combat', 'Propose a battle'), run: () => window.dispatchEvent(new CustomEvent(PROPOSE_BATTLE_EVENT, { detail: { peerId: at.peerId } })) }
  ]
  return (
    <>
      {/* Le menu s'ouvre à l'appui du clic droit : le « contextmenu » qui suit (relâchement) tombe sur ce fond -> on l'ignore
          pendant 300 ms, sinon le menu se refermait aussitôt. */}
      <div
        className="fixed inset-0 z-[70]"
        onClick={() => setAt(null)}
        onContextMenu={(e) => {
          e.preventDefault()
          if (performance.now() - openedAt.current > 300) setAt(null)
        }}
      />
      <div
        className="fixed z-[71] w-52 rounded-xl border border-slate-600 bg-slate-900 p-1 text-sm shadow-xl"
        style={{ left: Math.min(at.x, window.innerWidth - 216), top: Math.min(at.y, window.innerHeight - 100) }}
      >
        <div className="px-2 py-1 text-xs font-semibold text-slate-400">{at.peerId}</div>
        {items.map((it) => (
          <button
            key={it.label}
            type="button"
            tabIndex={-1}
            onClick={() => {
              setAt(null)
              it.run()
            }}
            className="block w-full rounded-lg px-2 py-1 text-left text-slate-100 hover:bg-[var(--accent)] hover:text-white"
          >
            {it.label}
          </button>
        ))}
      </div>
    </>
  )
}
