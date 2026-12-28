// Invitation à une Arène : bandeau qui clignote en haut du lanceur, quel que soit l'onglet (comme InviteBanner).
// « Rejoindre » ouvre l'onglet Arène et entre dans la salle (sans ROM Blanc 2 : l'onglet dit quoi charger).
// Caché pendant qu'une partie coop invite (un bandeau à la fois). Déjà dans une arène : affiché aussi, mais sans
// raccourci clavier (rejoindre fait quitter la mienne) ; pendant un combat ou un tournoi, on prévient seulement.
import { useEffect } from 'react'
import { tr } from '@shared/lang/tr'
import { cupRunning } from '@shared/arena/room'
import { joinArenaRoom, useArena } from '../net/arenaService'
import { useArenaBattle } from '../net/arenaBattle'
import { canPlay, dismissArenaInvite, getTransport, useNet } from '../net/session'
import { getMyLook } from '../game/avatarTexture'

export default function ArenaInviteBanner({ onOpenTab, onJoin }: { onOpenTab: () => void; onJoin?: (host: string) => void }) {
  const net = useNet()
  const arena = useArena()
  const fight = useArenaBattle()
  const inArena = arena.role !== null
  const busy = (!!fight.id && (fight.side !== null || fight.watching)) || !!arena.state?.battle || (!!arena.state && cupRunning(arena.state))
  const invites = net.arenaInvites.filter((h) => h !== arena.host) // l'arène où je suis déjà ne compte pas
  const host = net.invites.length === 0 ? invites[0] : undefined

  const join = async (h: string): Promise<void> => {
    onOpenTab()
    const ds = await window.api.getDsRom().catch(() => null)
    const t = getTransport()
    if (ds?.status !== 'ok' || !t || !canPlay(net)) return // l'onglet Arène montre l'invitation et ce qui manque
    dismissArenaInvite(h)
    if (onJoin) return onJoin(h) // 2J scindé : les deux moitiés y vont
    joinArenaRoom(t, net.username, h, getMyLook())
  }

  // Entrée = rejoindre, Échap = ignorer (sans gêner un champ texte).
  useEffect(() => {
    if (!host || inArena) return
    const onKey = (e: KeyboardEvent): void => {
      const tag = (e.target as HTMLElement | null)?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA') return
      if (e.key === 'Enter') {
        e.preventDefault()
        e.stopPropagation()
        void join(host)
      } else if (e.key === 'Escape') {
        e.preventDefault()
        e.stopPropagation()
        dismissArenaInvite(host)
      }
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [host, inArena])

  if (!host) return null
  return (
    <div className="pointer-events-none fixed inset-x-0 top-3 z-[1000] flex justify-center px-4">
      <style>{`@keyframes arena-invite-blink{0%,100%{box-shadow:0 0 0 0 rgba(251,191,36,.9);background-color:rgba(120,53,15,.97)}50%{box-shadow:0 0 0 6px rgba(251,191,36,0);background-color:rgba(217,119,6,.97)}}`}</style>
      <div
        role="alert"
        style={{ animation: 'arena-invite-blink 1s ease-in-out infinite' }}
        className="pointer-events-auto flex items-center gap-4 rounded-2xl border-2 border-amber-300 px-5 py-3 text-white shadow-2xl"
      >
        <span className="text-2xl">⚔</span>
        <span className="text-sm">
          <strong className="text-base">{host}</strong> {tr('t’invite dans son arène !', 'invites you to their arena!')}
          {inArena && (
            <span className="block text-xs text-amber-100">
              {busy
                ? tr('Tu pourras la rejoindre après le combat.', 'You can join it after the battle.')
                : arena.role === 'host'
                  ? tr('La rejoindre fermera ton arène.', 'Joining will close your arena.')
                  : tr('La rejoindre te fera quitter l’arène où tu es.', 'Joining will make you leave your current arena.')}
            </span>
          )}
          {invites.length > 1 && <span className="block text-xs text-amber-100">{tr(`+${invites.length - 1} autre(s) invitation(s)`, `+${invites.length - 1} more invitation(s)`)}</span>}
        </span>
        {!busy && (
          <button type="button" tabIndex={-1} onClick={(e) => { e.currentTarget.blur(); void join(host) }} className="rounded-xl bg-white px-4 py-1 text-sm font-bold text-amber-800 hover:bg-amber-100">
            {inArena ? tr('Rejoindre', 'Join') : tr('Rejoindre (Entrée)', 'Join (Enter)')}
          </button>
        )}
        <button type="button" tabIndex={-1} onClick={() => dismissArenaInvite(host)} className="rounded-xl bg-amber-950/60 px-3 py-1 text-sm hover:bg-amber-950">
          {inArena ? tr('Ignorer', 'Ignore') : tr('Ignorer (Échap)', 'Ignore (Esc)')}
        </button>
      </div>
    </div>
  )
}
