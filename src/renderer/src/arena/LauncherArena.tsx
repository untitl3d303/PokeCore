// Onglet Arène du lanceur : créer une arène ou rejoindre une invitation, puis la salle.
// Bloqué sans ROM Blanc 2 (terrain et sprites Blanc 2 pour tout le monde, choix du joueur step 500).
import { useEffect, useState } from 'react'
import { tr } from '@shared/lang/tr'
import { createArenaRoom, dismissArenaEnd, joinArenaRoom, leaveArena, useArena, type ArenaEnd } from '../net/arenaService'
import { canPlay, dismissArenaInvite, getTransport, useNet } from '../net/session'
import { getMyLook } from '../game/avatarTexture'
import ArenaRoom from './ArenaRoom'
import './arena.css'

const END_TEXT: Record<ArenaEnd, [string, string]> = {
  'host-offline': ['L’hôte de l’arène est hors ligne.', 'The arena host is offline.'],
  'not-invited': ['Tu n’es pas (ou plus) invité dans cette arène.', 'You are not (or no longer) invited to this arena.'],
  full: ['L’arène est pleine.', 'The arena is full.'],
  closed: ['L’arène a été fermée.', 'The arena was closed.'],
  kicked: ['L’hôte t’a exclu de l’arène.', 'The host kicked you from the arena.'],
  timeout: ['L’hôte ne répond pas.', 'The host does not answer.']
}

export default function LauncherArena({ onOpenRom, onJoin }: { onOpenRom?: () => void; onJoin?: (host: string) => void }) {
  const net = useNet()
  const arena = useArena()
  const [ds, setDs] = useState<boolean | null>(null)
  useEffect(() => {
    void window.api.getDsRom().then((v) => setDs(v.status === 'ok')).catch(() => setDs(false))
  }, [])

  if (arena.state) {
    return <ArenaRoom state={arena.state} me={net.username} /> // l'écran de combat est posé par Launcher (au-dessus de tous les onglets)
  }
  if (arena.role === 'guest') {
    return (
      <div className="flex flex-col items-start gap-3 text-sm text-slate-300">
        {tr(`Connexion à l’arène de ${arena.host}…`, `Joining ${arena.host}'s arena…`)}
        <button type="button" tabIndex={-1} onClick={leaveArena} className="rounded-xl bg-slate-800 px-4 py-1 hover:bg-slate-700">
          {tr('Annuler', 'Cancel')}
        </button>
      </div>
    )
  }

  const online = canPlay(net) && !!getTransport()
  const look = getMyLook()
  const blocked = ds === false
  return (
    <div className="flex flex-col gap-3">
      {arena.ended && (
        <div className="flex items-center justify-between rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-2 text-sm">
          {tr(...END_TEXT[arena.ended])}
          <button type="button" tabIndex={-1} onClick={dismissArenaEnd} className="rounded-xl bg-slate-800 px-3 py-0.5 text-xs hover:bg-slate-700">
            OK
          </button>
        </div>
      )}
      {blocked && (
        <div className="hud-panel flex items-center justify-between gap-3 rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm">
          <span>{tr('L’Arène se joue sur le terrain et avec les sprites de {#Mon} Blanc 2 : charge d’abord une ROM Blanc 2 ou Noir 2.', 'The Arena uses the {#Mon} White 2 field and sprites: load a White 2 or Black 2 ROM first.')}</span>
          {onOpenRom && <button type="button" tabIndex={-1} onClick={onOpenRom} className="hud-btn shrink-0 rounded-full bg-slate-800 px-3 py-1 text-sm hover:bg-slate-700">ROM</button>}
        </div>
      )}
      {!online && <div className="text-sm text-slate-400">{tr('Connecte-toi au réseau (bouton en haut à droite) pour créer ou rejoindre une arène.', 'Connect to the network (top right button) to create or join an arena.')}</div>}

      <button
        type="button"
        tabIndex={-1}
        disabled={!online || blocked || ds === null}
        onClick={() => { const t = getTransport(); if (t) createArenaRoom(t, net.username, look) }}
        className="hud-panel flex flex-col items-start gap-1 rounded-xl border-2 border-dashed border-slate-700 px-4 py-3 text-left hover:border-[var(--accent)] disabled:cursor-not-allowed disabled:opacity-40"
      >
        <div className="text-lg font-bold text-[var(--accent)]">{tr('＋ Créer une arène', '＋ Create an arena')}</div>
        <div className="text-sm text-slate-400">{tr('Tu choisis les règles, tu invites tes amis : 1 contre 1, 2 contre 2 ou tournoi à 4 ou 8.', 'You choose the rules and invite your friends: 1 vs 1, 2 vs 2 or a cup of 4 or 8.')}</div>
      </button>

      {net.arenaInvites.map((h) => (
        <div key={h} className="flex items-center justify-between rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3">
          <span className="text-sm">
            <strong>{h}</strong> {tr('t’invite dans son arène', 'invites you to their arena')}
          </span>
          <span className="flex gap-2">
            <button
              type="button"
              tabIndex={-1}
              disabled={blocked || !online}
              onClick={() => { const t = getTransport(); dismissArenaInvite(h); if (onJoin) onJoin(h); else if (t) joinArenaRoom(t, net.username, h, look) }}
              className="rounded-xl bg-[var(--accent)] px-4 py-1 text-sm font-semibold text-slate-950 disabled:opacity-40"
            >
              {tr('Rejoindre', 'Join')}
            </button>
            <button type="button" tabIndex={-1} onClick={() => dismissArenaInvite(h)} className="rounded-xl bg-slate-800 px-3 py-1 text-sm hover:bg-slate-700">
              {tr('Ignorer', 'Ignore')}
            </button>
          </span>
        </div>
      ))}
    </div>
  )
}
