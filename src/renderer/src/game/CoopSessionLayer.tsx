// Fenêtres de la partie en cours : sauvegarder avant de quitter, joueur parti (hôte), pause commune, inviter en jeu.
import { useEffect, useRef, useState } from 'react'
import { tr } from '@shared/lang/tr'
import { useMenuNav } from '../ui/useMenuNav'
import Modal from '../ui/Modal'
import { getGameRoom, useGameRoom } from '../net/gameRoomService'
import { getFriends, useNet } from '../net/session'
import { isUpToDate } from './saveLocation'

interface Choice {
  label: string
  onClick: () => void
  main?: boolean
}

function ChoiceDialog({ title, text, choices, onBack }: { title: string; text: string; choices: Choice[]; onBack: () => void }) {
  const ref = useRef<HTMLDivElement>(null)
  useMenuNav(ref, { priority: 10, onBack })
  return (
    <div ref={ref} className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-6" role="alertdialog" aria-modal="true">
      <div className="flex w-full max-w-md flex-col gap-3 rounded-2xl border-2 border-[var(--accent)] bg-slate-900 p-5 text-slate-100 shadow-2xl">
        <div className="text-lg font-bold text-[var(--accent)]">{title}</div>
        <p className="text-sm text-slate-300">{text}</p>
        <div className="flex flex-wrap justify-end gap-2">
          {choices.map((c) => (
            <button
              key={c.label}
              type="button"
              data-nav-default={c.main || undefined}
              onClick={c.onClick}
              className={c.main ? 'rounded-xl bg-[var(--accent)] px-4 py-2 text-sm font-bold text-slate-950 hover:brightness-110' : 'rounded-xl bg-slate-800 px-4 py-2 text-sm font-semibold hover:bg-slate-700'}
            >
              {c.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}

// « ← Menu » : proposer de sauvegarder, sauf si rien n'a changé depuis la dernière sauvegarde (raison = « pour rejoindre X » quand on part rejoindre un ami).
function QuitDialog({ reason, save, onQuit, onCancel }: { reason?: string; save: () => Promise<unknown>; onQuit: () => void; onCancel: () => void }) {
  const [busy, setBusy] = useState(false)
  const [upToDate, setUpToDate] = useState<boolean | null>(null) // null = on regarde
  const room = useGameRoom()
  const others = (room.state?.players.length ?? 1) - 1
  useEffect(() => {
    let live = true
    void window.api.getSaveStatus().then(
      (st) => {
        if (!live) return
        const ok = isUpToDate(st)
        if (ok && others <= 0) onQuit() // seul et déjà sauvegardé : rien à demander
        else setUpToDate(ok)
      },
      () => live && setUpToDate(false)
    )
    return () => {
      live = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const extra = others > 0 ? (room.role === 'host' ? tr(' Un autre joueur deviendra l’hôte.', ' Another player will become the host.') : tr(' Les autres joueurs continuent sans toi.', ' The other players keep playing without you.')) : ''
  if (upToDate === null) return null
  const title = reason ? tr(`Quitter ${reason} ?`, `Leave ${reason}?`) : tr('Quitter la partie ?', 'Leave the game?')
  if (upToDate) {
    return (
      <ChoiceDialog
        title={title}
        text={tr(`Ta partie est déjà sauvegardée.${extra}`, `Your game is already saved.${extra}`)}
        onBack={onCancel}
        choices={[
          { label: tr('Annuler', 'Cancel'), onClick: onCancel },
          { label: tr('Quitter', 'Leave'), main: true, onClick: onQuit }
        ]}
      />
    )
  }
  return (
    <ChoiceDialog
      title={title}
      text={tr(`Sauvegarder avant de quitter ? Ce qui n’est pas sauvegardé sera perdu.${extra}`, `Save before leaving? Anything not saved will be lost.${extra}`)}
      onBack={onCancel}
      choices={[
        { label: tr('Annuler', 'Cancel'), onClick: onCancel },
        { label: tr('Quitter sans sauvegarder', 'Leave without saving'), onClick: onQuit },
        {
          label: busy ? tr('Sauvegarde…', 'Saving…') : tr('Sauvegarder et quitter', 'Save and leave'),
          main: true,
          onClick: () => {
            if (busy) return
            setBusy(true)
            void save().finally(onQuit)
          }
        }
      ]}
    />
  )
}

// Hôte : un joueur est parti -> continuer, tout mettre en pause en l'attendant, ou quitter.
function PlayerLeftDialog({ name, onQuit }: { name: string; onQuit: () => void }) {
  const done = (): void => getGameRoom()?.dismissLeft(name)
  return (
    <ChoiceDialog
      title={tr(`${name} a quitté la partie`, `${name} left the game`)}
      text={tr('Il reprendra où il en était s’il revient (en rouvrant la sauvegarde ou par invitation).', 'They will pick up where they left off if they come back (by reopening the save or by invitation).')}
      onBack={done}
      choices={[
        { label: tr('Quitter', 'Leave'), onClick: () => { done(); onQuit() } },
        { label: tr('Mettre en pause', 'Pause the game'), onClick: () => { getGameRoom()?.act({ type: 'pause', by: '', waitFor: name }); done() } },
        { label: tr('Continuer', 'Continue'), main: true, onClick: done }
      ]}
    />
  )
}

function PauseOverlay({ waitFor, host }: { waitFor: string; host: boolean }) {
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/75" role="status">
      <div className="flex flex-col items-center gap-3 rounded-2xl border-2 border-amber-300 bg-slate-900 px-8 py-6 text-slate-100 shadow-2xl">
        <div className="text-2xl font-bold text-amber-300">{tr('⏸ Pause', '⏸ Paused')}</div>
        <p className="text-sm text-slate-300">{tr('En attente de', 'Waiting for')} <strong>{waitFor}</strong>… {tr('La partie reprend dès son retour.', 'The game resumes when they return.')}</p>
        {host ? (
          <button type="button" onClick={() => getGameRoom()?.act({ type: 'resume', by: '' })} className="rounded-xl bg-[var(--accent)] px-4 py-2 text-sm font-bold text-slate-950 hover:brightness-110">
            {tr('Reprendre sans lui', 'Resume without them')}
          </button>
        ) : (
          <p className="text-xs text-slate-500">{tr('Seul l’hôte peut reprendre avant son retour.', 'Only the host can resume before they return.')}</p>
        )}
      </div>
    </div>
  )
}

// Inviter un ami en pleine partie (une partie solo devient coop).
function InvitePanel({ onInvite, onClose }: { onInvite: (name: string) => Promise<string>; onClose: () => void }) {
  useNet()
  const room = useGameRoom()
  const [msg, setMsg] = useState('')
  const f = getFriends()
  const inGame = new Set(room.state?.players.map((p) => p.name) ?? [])
  const list = (f?.friends() ?? []).filter((n) => !inGame.has(n) && !room.state?.banned.includes(n))
  return (
    <Modal title={tr('Inviter dans la partie', 'Invite to the game')} onClose={onClose}>
      {!f && <p className="text-sm text-slate-400">{tr('Connecte-toi en ligne (lanceur, onglet Amis) pour inviter.', 'Go online (launcher, Friends tab) to invite.')}</p>}
      {f && list.length === 0 && <p className="text-sm text-slate-400">{tr('Aucun ami à inviter.', 'No friends to invite.')}</p>}
      {f && list.map((n) => (
        <div key={n} className="flex items-center justify-between rounded-xl bg-slate-800 px-4 py-2">
          <span className="flex items-center gap-2">
            <span className={`h-2 w-2 rounded-full ${f.isOnline(n) ? 'bg-emerald-400' : 'bg-slate-500'}`} />
            {n}
          </span>
          <button
            type="button"
            disabled={!f.isOnline(n)}
            onClick={() => void onInvite(n).then(setMsg)}
            className="rounded-xl bg-[var(--accent)] px-3 py-1 text-sm font-bold text-slate-950 hover:brightness-110 disabled:opacity-40"
          >
            {tr('Inviter', 'Invite')}
          </button>
        </div>
      ))}
      {msg && <p className="text-sm text-emerald-300">{msg}</p>}
    </Modal>
  )
}

export interface SessionProps {
  quitAsk: boolean
  quitReason?: string
  onCancelQuit: () => void
  onAskQuit: () => void
  onExit: () => void
  save: () => Promise<unknown>
  inviteOpen: boolean
  onCloseInvite: () => void
  onInvite?: (name: string) => Promise<string>
}

export default function CoopSessionLayer(p: SessionProps) {
  const room = useGameRoom()
  const paused = room.state?.paused ?? null
  const left = room.role === 'host' && !paused ? room.left[0] : undefined
  return (
    <>
      {paused && !p.quitAsk && <PauseOverlay waitFor={paused} host={room.role === 'host'} />}
      {left && !p.quitAsk && <PlayerLeftDialog name={left} onQuit={p.onAskQuit} />}
      {p.inviteOpen && p.onInvite && <InvitePanel onInvite={p.onInvite} onClose={p.onCloseInvite} />}
      {p.quitAsk && <QuitDialog reason={p.quitReason} save={p.save} onQuit={p.onExit} onCancel={p.onCancelQuit} />}
    </>
  )
}
