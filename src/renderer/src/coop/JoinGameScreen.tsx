// Rejoindre une partie déjà en cours (invitation reçue, ou sauvegarde multi rouverte pendant que les autres jouent).
// Mode équipes : choix de l'équipe en voyant celles déjà formées et leurs joueurs.
import { useEffect, useRef, useState } from 'react'
import { needsTeam, ROOM_ERROR_TEXT, teamsView, type GameRoomState } from '@shared/coop/gameRoom'
import { TEAM_COLORS } from '@shared/coop/teams'
import { MODES } from '@shared/game'
import { getMate, getTransport } from '../net/session'
import { getGameRoom, leaveRoom, startRoom, useGameRoom } from '../net/gameRoomService'
import { tr } from '@shared/lang/tr'
import HudFrame from '../ui/HudFrame'

interface Props {
  host: string
  groupId: string
  me: string
  ids?: string[] // identifiants de ma sauvegarde de cette partie (absent = première fois)
  prepare: (s: GameRoomState) => Promise<string | null> // active / crée ma sauvegarde pour ce groupe (texte = raison du refus)
  onReady: (s: GameRoomState) => void
  onRetry?: () => void // plus personne au bout du fil : chercher à nouveau qui joue, ou entrer en premier
  onBack: () => void
}

const GONE = ['host-offline', 'timeout', 'closed']

export default function JoinGameScreen({ host, groupId, me, ids, prepare, onReady, onRetry, onBack }: Props) {
  const [error, setError] = useState('')
  const [inside, setInside] = useState(false)
  const room = useGameRoom()
  const once = useRef(false)

  useEffect(() => {
    if (once.current) return
    once.current = true
    const t = getTransport()
    if (!t) return setError(tr('Pas connecté en ligne.', 'Not connected online.'))
    const r = startRoom(t, me, getMate()?.mate)
    if (ids) r.bring(ids)
    void r.join(host, groupId).then(async (err) => {
      if (r.stopped) return // j'ai fait Retour
      // ma partie : elle s'ouvre quand même, sans erreur à lire ni bouton à presser
      if (err && onRetry && GONE.includes(err)) return onRetry()
      if (err) return setError(ROOM_ERROR_TEXT[err as keyof typeof ROOM_ERROR_TEXT] ?? tr('Impossible de rejoindre la partie.', 'Unable to join the game.'))
      const why = r.state ? await prepare(r.state) : null
      if (why) {
        leaveRoom()
        return setError(why)
      }
      setInside(true)
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [host, groupId, me, prepare])

  const st = room.state
  const mine = st?.players.find((p) => p.name === me.toLowerCase())
  const pick = st && inside && needsTeam(st, me)
  useEffect(() => {
    if (inside && st && !needsTeam(st, me)) onReady(st)
  }, [inside, st, me, onReady])

  return (
    <div className="hud-bg relative flex h-full w-full items-center justify-center overflow-hidden bg-slate-950 p-6 text-slate-100">
      <HudFrame />
      <div className="hud-menu relative flex w-full max-w-xl flex-col gap-4 rounded-2xl border-2 border-slate-700 bg-slate-900 p-6 shadow-2xl">
        <h1 className="text-xl font-bold text-[var(--accent)]">{tr(`Partie de ${host}`, `${host}'s game`)}</h1>
        {error ? (
          <p className="text-sm text-red-400">{error}</p>
        ) : !pick ? (
          <p className="text-sm text-slate-300">{tr('Connexion à la partie en cours…', 'Connecting to the game in progress…')}</p>
        ) : (
          <>
            <p className="text-sm text-slate-300">
              Mode {MODES.find((m) => m.id === st.settings.mode)?.name ?? st.settings.mode} · PvP {st.settings.pvp ? tr('oui (protégé 5 min en arrivant)', 'yes (protected for 5 min on arrival)') : tr('non', 'no')}
              {tr('. Choisis ton équipe :', '. Choose your team:')}
            </p>
            <div className="grid grid-cols-2 gap-3">
              {teamsView(st).map((t) => (
                <button
                  key={t.team}
                  type="button"
                  disabled={t.free <= 0 && mine?.team !== t.team}
                  onClick={() => getGameRoom()?.act({ type: 'team', by: me, name: me, team: t.team })}
                  style={{ borderColor: TEAM_COLORS[t.team] }}
                  className="flex flex-col gap-1 rounded-xl border-2 bg-slate-800 p-3 text-left hover:bg-slate-700 disabled:opacity-40"
                >
                  <span className="font-bold" style={{ color: TEAM_COLORS[t.team] }}>{tr('Équipe ', 'Team ')}{t.name}</span>
                  <span className="text-xs text-slate-300">{t.players.length ? t.players.join(' · ') : tr('vide', 'empty')}</span>
                  <span className="text-xs text-slate-500">{t.free > 0 ? tr(`${t.free} place(s)`, `${t.free} spot(s)`) : tr('complète', 'full')}</span>
                </button>
              ))}
            </div>
          </>
        )}
        <div className="flex gap-3">
          <button type="button" onClick={onBack} className="self-start rounded-xl bg-slate-800 px-4 py-2 text-sm hover:bg-slate-700">
            {tr('← Retour', '← Back')}
          </button>
          {error && onRetry && (
            <button type="button" onClick={onRetry} className="self-start rounded-xl bg-slate-800 px-4 py-2 text-sm hover:bg-slate-700">
              {tr('Réessayer', 'Try again')}
            </button>
          )}
        </div>
      </div>
    </div>
  )

}
