import { useEffect } from 'react'
import { dismissInvite, useNet } from '../net/session'
import { useArenaBattle } from '../net/arenaBattle'
import { tr } from '@shared/lang/tr'

// Bandeau qui clignote en haut de l'écran quand un ami m'invite à son salon.
// En jeu (inGame), « Rejoindre » passe par la fenêtre « Sauvegarder avant de quitter ? » ; le clavier reste au jeu.
export default function InviteBanner({ onJoin, inGame = false }: { onJoin?: (host: string) => void; inGame?: boolean }) {
  const net = useNet()
  const host = net.invites[0]
  const fight = useArenaBattle()
  const inArenaBattle = !!fight.id && (fight.side !== null || fight.watching) // Entrée / Échap restent au combat d'Arène

  // Entrée = rejoindre, Échap = ignorer (sans gêner un champ texte).
  useEffect(() => {
    if (!host || inGame || inArenaBattle) return // en jeu, Entrée/Échap restent au jeu
    const onKey = (e: KeyboardEvent): void => {
      const tag = (e.target as HTMLElement | null)?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA') return
      if (e.key === 'Enter' && onJoin && !inGame) {
        e.preventDefault()
        e.stopPropagation()
        onJoin(host)
      } else if (e.key === 'Escape') {
        e.preventDefault()
        e.stopPropagation()
        dismissInvite(host)
      }
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [host, onJoin, inGame, inArenaBattle])

  if (!host) return null
  return (
    <div className="pointer-events-none fixed inset-x-0 top-3 z-[1000] flex justify-center px-4">
      <style>{`@keyframes invite-blink{0%,100%{box-shadow:0 0 0 0 rgba(52,211,153,.9);background-color:rgba(6,78,59,.97)}50%{box-shadow:0 0 0 6px rgba(52,211,153,0);background-color:rgba(16,185,129,.97)}}`}</style>
      <div
        role="alert"
        style={{ animation: 'invite-blink 1s ease-in-out infinite' }}
        className="pointer-events-auto flex items-center gap-4 rounded-2xl border-2 border-emerald-300 px-5 py-3 text-white shadow-2xl"
      >
        <span className="text-2xl">✉</span>
        <span className="text-sm">
          {net.via[host] ? (
            <>
              <strong className="text-base">{net.via[host]}</strong> {net.inGame[host] ? tr(`t’invite dans la partie de ${host} !`, `invites you to ${host}'s game!`) : tr(`t’invite au salon de ${host} !`, `invites you to ${host}'s lobby!`)}
            </>
          ) : (
            <>
              <strong className="text-base">{host}</strong> {net.inGame[host] ? tr('t’invite dans sa partie !', 'invites you to their game!') : tr('t’invite à son salon !', 'invites you to their lobby!')}
            </>
          )}
          {net.inGame[host] && <span className="block text-xs text-emerald-100">{tr('Partie déjà en cours : tu la rejoins directement.', 'Game already in progress: you join it directly.')}</span>}
          {inGame && onJoin && <span className="block text-xs text-emerald-100">{tr('Ta partie te proposera de sauvegarder avant.', 'Your game will offer to save first.')}</span>}
          {net.invites.length > 1 && <span className="block text-xs text-emerald-100">{tr(`+${net.invites.length - 1} autre(s) invitation(s)`, `+${net.invites.length - 1} more invitation(s)`)}</span>}
        </span>
        {onJoin && (
          <button type="button" tabIndex={-1} onClick={(e) => { e.currentTarget.blur(); onJoin(host) }} className="rounded-xl bg-white px-4 py-1 text-sm font-bold text-emerald-800 hover:bg-emerald-100">
            {inGame ? tr('Rejoindre', 'Join') : tr('Rejoindre (Entrée)', 'Join (Enter)')}
          </button>
        )}
        <button type="button" onClick={() => dismissInvite(host)} className="rounded-xl bg-emerald-950/60 px-3 py-1 text-sm hover:bg-emerald-950">
          {tr('Ignorer (Échap)', 'Ignore (Esc)')}
        </button>
      </div>
    </div>
  )
}
