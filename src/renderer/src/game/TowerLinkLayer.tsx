// Tour de Combat à deux joueurs : invitation reçue, choix de l'ami, attente, écran de combat (celui du jeu, en mode « entre joueurs »).
import { useEffect, useState, useSyncExternalStore } from 'react'
import { tr } from '@shared/lang/tr'
import type { BattleAction } from '@shared/battle'
import { TENT_TRAINER, TENT_TRAINER_B } from '@shared/battleTent'
import { audio } from '../audio'
import { attachTowerLink, towerLink, useTowerLink } from '../net/towerLinkHub'
import BattleScreen from './BattleScreen'
import { getDialogState, subscribeDialog } from './dialogBus'
import TowerLinkMenu from './TowerLinkMenu'

interface Props {
  group: number
  index: number
  blocked: boolean // combat, évolution... : une invitation reçue attend la fin
  onOpenChange: (open: boolean) => void // fenêtre ou combat ouvert : le joueur ne bouge plus
}

export default function TowerLinkLayer({ group, index, blocked, onOpenChange }: Props) {
  const l = useTowerLink()
  const [confirmRun, setConfirmRun] = useState(false)
  const talking = useSyncExternalStore(subscribeDialog, () => getDialogState().open)
  const invited = !!l.invite && !blocked && !talking && l.phase === 'idle'
  const open = l.phase !== 'idle' || invited
  const fighting = l.phase === 'battle' && !!l.view
  useEffect(() => attachTowerLink(), [])
  useEffect(() => onOpenChange(open), [open, onOpenChange])
  useEffect(() => {
    if (!fighting) return
    void audio.battleMusic(-1)
    return () => void audio.restoreMapMusic(group, index)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fighting])
  // phrases de défaite des deux dresseurs (lues dans la ROM), comme avec un partenaire de l'ordinateur
  const [lose, setLose] = useState<string | undefined>(undefined)
  useEffect(() => {
    setLose(undefined)
    if (l.phase === 'battle') void window.api.tentView().then((v) => setLose(v?.lose || undefined))
  }, [l.phase])

  const act = (a: BattleAction): void => (a.type === 'run' ? setConfirmRun(true) : towerLink()?.act(a))
  const waiting = l.phase === 'asking' || l.phase === 'waiting' || l.phase === 'stand'
  const waitText =
    l.phase === 'asking' ? tr(`En attente de la réponse de ${l.mate}…`, `Waiting for ${l.mate} to reply…`)
      : l.phase === 'waiting' ? tr(`En attente de ${l.mate} au guichet « liaison »…`, `Waiting for ${l.mate} at the link counter…`)
        : tr(`En attente du choix de ${l.mate}…`, `Waiting for ${l.mate}’s choice…`)
  return (
    <>
      {invited && (
        <TowerLinkMenu
          dim={false}
          text={tr(`${l.invite} veut faire la Tour de Combat à deux avec toi. Si tu acceptes, rejoins le guichet « liaison » de l’accueil.`, `${l.invite} wants to take the Battle Tower link challenge with you. If you accept, go to the link counter in the lobby.`)}
          options={[tr('Accepter', 'Accept'), tr('Refuser', 'Decline')]}
          cancel={1}
          onPick={(i) => towerLink()?.respond(i === 0)}
        />
      )}
      {l.notice && !open && (
        <div className="pointer-events-none fixed right-3 top-3 z-[63] rounded bg-black/80 px-3 py-2 text-sm text-white">
          {tr(`${l.notice} a quitté le défi.`, `${l.notice} left the challenge.`)}
        </div>
      )}
      {l.phase === 'choose' && (
        <TowerLinkMenu
          text={tr('Avec qui faire le défi ?', 'Who will you take the challenge with?')}
          options={[...l.mates, tr('Retour', 'Back')]}
          cancel={l.mates.length}
          onPick={(i) => towerLink()?.pick(l.mates[i] ?? null)}
        />
      )}
      {waiting && (
        <TowerLinkMenu
          key={l.phase}
          text={waitText}
          options={[tr('Attendre', 'Wait'), l.phase === 'stand' ? tr('Ne plus attendre', 'Stop waiting') : tr('Annuler', 'Cancel')]}
          cancel={l.phase === 'stand' ? 0 : 1}
          onPick={(i) => i === 1 && towerLink()?.cancel()}
        />
      )}
      {l.phase === 'battle' && (
        <div className="fixed inset-0 z-[60] bg-black">
          {l.view ? (
            <BattleScreen group={group} index={index} onTallGrass={false} trainerId={TENT_TRAINER} trainerId2={TENT_TRAINER_B} defeatText={lose} pvp={{ view: l.view, act }} onClose={() => towerLink()?.closeBattle()} />
          ) : (
            <div className="flex h-full items-center justify-center text-white">{tr('Préparation du combat…', 'Preparing the battle…')}</div>
          )}
          {l.view?.waiting && !l.view.result && !l.solo && (
            <div className="pointer-events-none fixed left-1/2 top-3 z-[61] -translate-x-1/2 rounded bg-black/70 px-3 py-1 text-sm text-white">
              {tr(`En attente de ${l.mate}…`, `Waiting for ${l.mate}…`)}
            </div>
          )}
          {l.solo && !l.view?.result && (
            <div className="pointer-events-none fixed left-1/2 top-12 z-[61] -translate-x-1/2 rounded bg-amber-900/90 px-3 py-1 text-sm text-white">
              {tr(`${l.mate} n’est plus là : l’ordinateur joue à sa place jusqu’à la fin de ce combat.`, `${l.mate} is gone: the computer plays for them until this battle ends.`)}
            </div>
          )}
        </div>
      )}
      {confirmRun && l.phase === 'battle' && !l.view?.result && (
        <TowerLinkMenu
          text={tr('Abandonner le combat ? Votre équipe perdra le défi.', 'Forfeit the battle? Your team will lose the challenge.')}
          options={[tr('Continuer', 'Continue'), tr('Abandonner', 'Forfeit')]}
          cancel={0}
          onPick={(i) => {
            setConfirmRun(false)
            if (i === 1) towerLink()?.act({ type: 'run' })
          }}
        />
      )}
    </>
  )
}
