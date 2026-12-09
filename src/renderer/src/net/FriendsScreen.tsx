import { useEffect, useState } from 'react'
import { useNet, getFriends, STATUS_TEXT } from './session'
import type { FriendError } from './friendsService'
import { tr } from '@shared/lang/tr'

const errText = (e: FriendError): string =>
  ({
    invalid: tr('Nom invalide (3 à 16 caractères : lettres, chiffres, _ ou -).', 'Invalid name (3 to 16 characters: letters, digits, _ or -).'),
    self: tr('C’est toi !', 'That’s you!'),
    'already-friends': tr('Vous êtes déjà amis.', 'You are already friends.'),
    'already-sent': tr('Demande déjà envoyée (elle sera renvoyée quand il sera en ligne).', 'Request already sent (it will be sent again when they are online).')
  })[e]

export default function FriendsScreen({ onBack }: { onBack: () => void }) {
  const net = useNet()
  const svc = getFriends()
  const [, setTick] = useState(0)
  const [target, setTarget] = useState('')
  const [msg, setMsg] = useState('')

  useEffect(() => svc?.subscribe(() => setTick((n) => n + 1)), [svc])

  async function send(): Promise<void> {
    if (!svc) return
    const e = await svc.sendRequest(target)
    setMsg(e ? errText(e) : tr('Demande envoyée.', 'Request sent.'))
    if (!e) setTarget('')
  }

  const entries = svc?.entries() ?? []
  const incoming = entries.filter((e) => e.status === 'pending-in')
  const outgoing = entries.filter((e) => e.status === 'pending-out')
  const friends = entries.filter((e) => e.status === 'friend')
  const btn = 'rounded-lg border-2 border-slate-700 px-3 py-1 text-sm hover:border-slate-500'

  return (
    <main className="mx-auto flex h-full max-w-3xl flex-col gap-5 overflow-y-auto bg-slate-900 p-8 text-slate-100">
      <h1 className="text-3xl font-bold text-[var(--accent)]">{tr('Amis', 'Friends')}</h1>
      <p className="text-sm text-slate-400">
        {tr('Toi :', 'You:')} <strong>{net.username || '—'}</strong> · {STATUS_TEXT[net.status]}
      </p>
      {!svc ? (
        <p className="text-sm text-amber-300">{tr('Connecte-toi au réseau depuis le lanceur pour gérer tes amis.', 'Connect to the network from the launcher to manage your friends.')}</p>
      ) : (
        <>
          <section className="flex flex-col gap-2">
            <h2 className="font-semibold text-slate-300">{tr('Ajouter un ami', 'Add a friend')}</h2>
            <div className="flex gap-2">
              <input
                value={target}
                maxLength={16}
                onChange={(e) => setTarget(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && void send()}
                placeholder={tr('Nom d’utilisateur', 'Username')}
                className="w-64 rounded-lg border-2 border-slate-700 bg-slate-800 px-3 py-2 outline-none focus:border-[var(--accent)]"
              />
              <button type="button" onClick={() => void send()} className="hud-btn rounded-lg bg-[var(--accent)] px-4 py-2 font-semibold text-slate-900 hover:brightness-110">
                {tr('Envoyer la demande', 'Send request')}
              </button>
            </div>
            {msg && <p className="text-sm text-slate-300">{msg}</p>}
          </section>

          {incoming.length > 0 && (
            <section className="flex flex-col gap-2">
              <h2 className="font-semibold text-slate-300">{tr('Demandes reçues', 'Requests received')}</h2>
              {incoming.map((e) => (
                <div key={e.name} className="flex items-center justify-between rounded-lg border border-slate-700 bg-slate-800 px-3 py-2">
                  <span>{e.name}</span>
                  <span className="flex gap-2">
                    <button type="button" className={btn} onClick={() => void svc.accept(e.name)}>{tr('Accepter', 'Accept')}</button>
                    <button type="button" className={btn} onClick={() => void svc.decline(e.name)}>{tr('Refuser', 'Decline')}</button>
                  </span>
                </div>
              ))}
            </section>
          )}

          {outgoing.length > 0 && (
            <section className="flex flex-col gap-2">
              <h2 className="font-semibold text-slate-300">{tr('Demandes envoyées (en attente)', 'Requests sent (pending)')}</h2>
              {outgoing.map((e) => (
                <div key={e.name} className="flex items-center justify-between rounded-lg border border-slate-700 bg-slate-800 px-3 py-2">
                  <span>{e.name}</span>
                  <button type="button" className={btn} onClick={() => void svc.remove(e.name)}>{tr('Annuler', 'Cancel')}</button>
                </div>
              ))}
            </section>
          )}

          <section className="flex flex-col gap-2">
            <h2 className="font-semibold text-slate-300">{tr(`Mes amis (${friends.length})`, `My friends (${friends.length})`)}</h2>
            {friends.length === 0 && <p className="text-sm text-slate-500">{tr('Aucun ami pour l’instant.', 'No friends yet.')}</p>}
            {friends.map((e) => (
              <div key={e.name} className="flex items-center justify-between rounded-lg border border-slate-700 bg-slate-800 px-3 py-2">
                <span className="flex items-center gap-2">
                  <span className={`inline-block h-3 w-3 rounded-full ${svc.isOnline(e.name) ? 'bg-emerald-400' : 'bg-slate-600'}`} />
                  {e.name}
                  <span className="text-xs text-slate-500">{svc.isOnline(e.name) ? tr('en ligne', 'online') : tr('hors ligne', 'offline')}</span>
                </span>
                <button type="button" className={btn} onClick={() => void svc.remove(e.name)}>{tr('Retirer', 'Remove')}</button>
              </div>
            ))}
          </section>
        </>
      )}
      <div>
        <button type="button" onClick={onBack} className="rounded-lg border-2 border-slate-700 px-4 py-2 hover:border-slate-500">
          {tr('Retour', 'Back')}
        </button>
      </div>
    </main>
  )
}
