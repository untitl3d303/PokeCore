// Écran de combat de l'Arène (plein écran) : l'écran de combat du jeu, en mode « entre joueurs »,
// sur le terrain Blanc 2 neutre avec les sprites Blanc 2 pour tous (imposés par net/arenaBattle).
import { useEffect, useState } from 'react'
import { useArena3d } from './useArena3d'
import { audio } from '../audio'
import { tr } from '@shared/lang/tr'
import type { BattleAction } from '@shared/battle'
import BattleScreen from '../game/BattleScreen'
import KeyButtons from '../game/KeyButtons'
import { battleKind } from '@shared/arena/rules'
import { arenaBattleAct, closeArenaBattle, useArenaBattle, useArenaLost } from '../net/arenaBattle'
import { getArena } from '../net/arenaService'
import ArenaPreview from './ArenaPreview'

export default function ArenaBattle({ me }: { me: string }) {
  const b = useArenaBattle()
  const lost = useArenaLost()
  const hold = useArena3d(b)
  const [confirmRun, setConfirmRun] = useState(false)
  // musique de combat de dresseur de la ROM pendant le combat (joueur ou spectateur), coupée à la sortie
  const fighting = !!b.id && (!!b.view || b.watching)
  useEffect(() => {
    if (!fighting) return
    void audio.battleMusic(-1)
    return () => audio.stopSong(400)
  }, [fighting])
  if (!b.id || (b.side === null && !b.watching)) return null

  const act = (a: BattleAction): void => (a.type === 'run' ? setConfirmRun(true) : arenaBattleAct(a))
  const btn = 'rounded-xl px-4 py-1 text-sm font-semibold text-white'
  if (b.watching) return <Watch hold={hold} />
  // combat annulé (équipe refusée, déconnexion avant le début...) : seulement un message
  const cancelled = b.result && ((b.result.winner === null && b.result.reason === 'cancel') || !b.view)
  return (
    <div className="fixed inset-0 z-[60] bg-black">
      {b.view && !hold && !cancelled && <BattleScreen group={0} index={0} onTallGrass={false} arena pvp={{ view: b.view, act }} onClose={closeArenaBattle} />}
      {!b.view && !b.result && b.preview && (
        <ArenaPreview p={b.preview} opponent={b.opponent} doubles={battleKind(getArena().state?.rules ?? { format: 'single', cupBattle: 'single' }) === 'double'} />
      )}
      {(!b.view || hold) && !b.result && !(b.preview && !b.view) && (
        <div className="fixed inset-0 z-[61] flex flex-col items-center justify-center gap-2 text-white">
          <div className="text-2xl font-bold italic">{tr(`${me} contre ${b.opponent}`, `${me} vs ${b.opponent}`)}</div>
          {!b.view && <div className="text-sm text-slate-400">{tr('Envoi des équipes et vérification par l’hôte…', 'Sending teams, the host checks them…')}</div>}
        </div>
      )}
      {lost.length > 0 && !b.result && (
        <div className="pointer-events-none fixed left-1/2 top-12 z-[61] -translate-x-1/2 rounded bg-amber-900/90 px-3 py-1 text-sm text-white">
          {tr(`Connexion perdue avec ${lost.join(', ')} : on l’attend…`, `Connection lost with ${lost.join(', ')}: waiting…`)}
        </div>
      )}
      {b.view?.waiting && !b.view.result && !b.result && (
        <div className="pointer-events-none fixed left-1/2 top-3 z-[61] -translate-x-1/2 rounded bg-black/70 px-3 py-1 text-sm text-white">
          {b.opponent.includes(' & ') ? tr('En attente des autres joueurs…', 'Waiting for the other players…') : tr(`En attente de ${b.opponent}…`, `Waiting for ${b.opponent}…`)}
        </div>
      )}
      {cancelled && (
        <div className="fixed inset-0 z-[95] flex items-center justify-center bg-black/60">
          <div className="max-w-md rounded-xl border border-slate-600 bg-slate-900 p-5 text-white">
            <p className="mb-3 whitespace-pre-line">{b.result?.text ?? tr('Combat annulé.', 'Battle cancelled.')}</p>
            <div className="flex justify-end">
              <KeyButtons items={[{ label: 'OK', className: `${btn} bg-slate-600`, run: closeArenaBattle }]} onBack={closeArenaBattle} />
            </div>
          </div>
        </div>
      )}
      {confirmRun && (
        <div className="fixed inset-0 z-[95] flex items-center justify-center bg-black/60">
          <div className="max-w-md rounded-xl border border-slate-600 bg-slate-900 p-5 text-white">
            <p className="mb-3">{tr(`Abandonner le combat ? ${b.opponent} gagnera.`, `Forfeit the battle? ${b.opponent} will win.`)}</p>
            <KeyButtons
              start={1}
              onBack={() => setConfirmRun(false)}
              items={[
                { label: tr('Abandonner', 'Forfeit'), className: `${btn} bg-rose-600`, run: () => { setConfirmRun(false); arenaBattleAct({ type: 'run' }) } },
                { label: tr('Continuer', 'Continue'), className: `${btn} bg-slate-600`, run: () => setConfirmRun(false) }
              ]}
            />
          </div>
        </div>
      )}
    </div>
  )
}

// Spectateur : le combat vu du côté gauche, sans menus ; « Ne plus regarder » ferme l'écran.
function Watch({ hold }: { hold: boolean }) {
  const b = useArenaBattle()
  const btn = 'rounded-xl px-4 py-1 text-sm font-semibold text-white'
  const noop = (): void => undefined
  return (
    <div className="fixed inset-0 z-[60] bg-black">
      {(!b.view || hold) && !b.result && (
        <div className="fixed inset-0 z-[61] flex items-center justify-center text-white">
          <div className="text-2xl font-bold italic">{b.opponent}</div>
        </div>
      )}
      {b.view && !hold && <BattleScreen group={0} index={0} onTallGrass={false} arena pvp={{ view: b.view, act: noop }} onClose={closeArenaBattle} />}
      <div className="fixed left-1/2 top-3 z-[61] flex -translate-x-1/2 items-center gap-3 rounded bg-black/70 px-3 py-1 text-sm text-white">
        <span>{tr(`👁 ${b.opponent}`, `👁 ${b.opponent}`)}</span>
        <button type="button" tabIndex={-1} className="rounded bg-slate-600 px-2 text-xs" onClick={closeArenaBattle}>
          {tr('Ne plus regarder', 'Stop watching')}
        </button>
      </div>
      {b.result && (
        <div className="fixed inset-0 z-[95] flex items-center justify-center bg-black/60">
          <div className="max-w-md rounded-xl border border-slate-600 bg-slate-900 p-5 text-white">
            <p className="mb-3 whitespace-pre-line">
              {b.result.winner ? tr(`${b.result.winner} gagne le combat !`, `${b.result.winner} wins the battle!`) : (b.result.text ?? tr('Combat annulé.', 'Battle cancelled.'))}
            </p>
            <div className="flex justify-end">
              <KeyButtons items={[{ label: 'OK', className: `${btn} bg-slate-600`, run: closeArenaBattle }]} onBack={closeArenaBattle} />
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
