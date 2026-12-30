import { useEffect, useState } from 'react'
import { getFriends, STATUS_TEXT, useNet } from './net/session'
import type { FriendError } from './net/friendsService'
import { tr } from '@shared/lang/tr'

const err = (e: FriendError): string => {
  switch (e) {
    case 'invalid':
      return tr('Nom invalide (3 à 16 caractères : lettres, chiffres, _ ou -).', 'Invalid name (3 to 16 characters: letters, digits, _ or -).')
    case 'self':
      return tr('C’est toi !', 'That’s you!')
    case 'already-friends':
      return tr('Vous êtes déjà amis.', 'You are already friends.')
    case 'already-sent':
      return tr('Demande déjà envoyée (renvoyée dès qu’il est en ligne).', 'Request already sent (resent as soon as they are online).')
  }
}

const btn = 'rounded-xl bg-slate-800 px-3 py-1 text-sm font-semibold hover:bg-slate-700'

// Amis (fenêtre « En ligne » du lanceur, et Paramètres > Amis en pleine partie) : liste, présence, demandes,
// salon coop avec un ami en un clic (lanceur) ou invitation dans la partie en cours (en jeu).
export default function LauncherFriends({ onRoomWith, onInvite }: { onRoomWith?: (friend: string) => void; onInvite?: (friend: string) => Promise<string> }) {
  const net = useNet()
  const svc = getFriends()
  const [, setTick] = useState(0)
  const [target, setTarget] = useState('')
  const [msg, setMsg] = useState('')
  useEffect(() => svc?.subscribe(() => setTick((n) => n + 1)), [svc])

  async function add(): Promise<void> {
    if (!svc) return
    const e = await svc.sendRequest(target)
    setMsg(e ? err(e) : tr('Demande envoyée.', 'Request sent.'))
    if (!e) setTarget('')
  }

  if (!svc) {
    return <p className="text-sm text-amber-300">{net.status === 'name-taken' ? STATUS_TEXT['name-taken'] : tr('Hors ligne : la connexion se refait toute seule. Tes amis apparaîtront dès que tu es en ligne.', 'Offline: the connection is restored automatically. Your friends will show up as soon as you are online.')}</p>
  }
  const entries = svc.entries()
  const incoming = entries.filter((e) => e.status === 'pending-in')
  const outgoing = entries.filter((e) => e.status === 'pending-out')
  const friends = entries.filter((e) => e.status === 'friend').sort((a, b) => Number(svc.isOnline(b.name)) - Number(svc.isOnline(a.name)))
  const row = 'flex items-center justify-between rounded-xl bg-slate-800/60 px-4 py-2'

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-2">
        <input
          value={target}
          maxLength={16}
          onChange={(e) => setTarget(e.target.value)}
          onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter') void add() }}
          placeholder={tr('Ajouter un ami (nom en ligne)', 'Add a friend (online name)')}
          className="w-64 rounded-xl border-2 border-transparent bg-slate-800 px-3 py-2 text-sm outline-none focus:border-[var(--accent)]"
        />
        <button type="button" tabIndex={-1} onClick={() => void add()} className="rounded-xl bg-[var(--accent)] px-4 py-2 text-sm font-semibold text-slate-950">
          {tr('Envoyer la demande', 'Send request')}
        </button>
      </div>
      {msg && <p className="text-xs text-slate-300">{msg}</p>}

      {incoming.map((e) => (
        <div key={e.name} className={`${row} border border-emerald-500/40`}>
          <span className="text-sm"><strong>{e.name}</strong> {tr('veut être ton ami', 'wants to be your friend')}</span>
          <span className="flex gap-2">
            <button type="button" tabIndex={-1} className={btn} onClick={() => void svc.accept(e.name)}>{tr('Accepter', 'Accept')}</button>
            <button type="button" tabIndex={-1} className={btn} onClick={() => void svc.decline(e.name)}>{tr('Refuser', 'Decline')}</button>
          </span>
        </div>
      ))}

      <div className="text-sm font-semibold text-slate-300">{tr(`Mes amis (${friends.length})`, `My friends (${friends.length})`)}</div>
      {friends.length === 0 && <p className="text-sm text-slate-500">{tr('Aucun ami pour l’instant : ajoute-en un avec son nom en ligne.', 'No friends yet: add one with their online name.')}</p>}
      {friends.map((e) => {
        const on = svc.isOnline(e.name)
        return (
          <div key={e.name} className={row}>
            <span className="flex items-center gap-2 text-sm">
              <span className={`inline-block h-3 w-3 rounded-full ${on ? 'bg-emerald-400' : 'bg-slate-600'}`} />
              {e.name}
              <span className="text-xs text-slate-500">{on ? tr('en ligne', 'online') : tr('hors ligne', 'offline')}</span>
            </span>
            <span className="flex gap-2">
              {onRoomWith && (
                <button type="button" tabIndex={-1} disabled={!on} onClick={() => onRoomWith(e.name)} className="rounded-xl bg-[var(--accent)] px-3 py-1 text-sm font-semibold text-slate-950 disabled:opacity-30">
                  {tr('Salon coop', 'Co-op lobby')}
                </button>
              )}
              {onInvite && (
                <button type="button" tabIndex={-1} disabled={!on} onClick={() => void onInvite(e.name).then(setMsg)} className="rounded-xl bg-[var(--accent)] px-3 py-1 text-sm font-semibold text-slate-950 disabled:opacity-30">
                  {tr('Inviter dans la partie', 'Invite to this game')}
                </button>
              )}
              <button type="button" tabIndex={-1} className={btn} onClick={() => void svc.remove(e.name)}>{tr('Retirer', 'Remove')}</button>
            </span>
          </div>
        )
      })}

      {outgoing.length > 0 && (
        <>
          <div className="text-sm font-semibold text-slate-300">{tr('Demandes envoyées', 'Sent requests')}</div>
          {outgoing.map((e) => (
            <div key={e.name} className={row}>
              <span className="text-sm">{e.name} <span className="text-xs text-slate-500">{tr('en attente', 'pending')}</span></span>
              <button type="button" tabIndex={-1} className={btn} onClick={() => void svc.remove(e.name)}>{tr('Annuler', 'Cancel')}</button>
            </div>
          ))}
        </>
      )}
    </div>
  )
}
