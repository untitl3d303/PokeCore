import { useEffect, useState } from 'react'
import { tr } from '@shared/lang/tr'
import { changeTakenName, takeBackName } from '../net/myName'
import { recoveryCode, showCode } from '../net/ownServer'
import { STATUS_TEXT, useNet } from '../net/session'

// Réglages > Réseau : mon nom réservé, son code de récupération, et de quoi le retrouver sur un autre PC.
export default function OnlineName({ ownServer }: { ownServer: boolean }) {
  const net = useNet()
  const [name, setName] = useState('')
  const [seen, setSeen] = useState(false)
  const [want, setWant] = useState('')
  const [code, setCode] = useState('')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    void window.api.getProfile().then((p) => setName(p.username))
  }, [net.status])

  const mine = name ? recoveryCode(name) : ''
  const taken = net.status === 'name-taken'

  async function recover(): Promise<void> {
    setBusy(true)
    const r = await takeBackName(want, code)
    setBusy(false)
    if (r === 'ok') {
      setCode('')
      setWant('')
    }
    setNote(
      r === 'ok'
        ? tr('✓ Nom retrouvé sur ce PC.', '✓ Name restored on this PC.')
        : r === 'wrong'
          ? tr('Nom ou code incorrect.', 'Wrong name or code.')
          : tr('Serveur injoignable, réessaie plus tard.', 'Server unreachable, try again later.')
    )
  }
  async function change(): Promise<void> {
    setBusy(true)
    const r = await changeTakenName(want)
    setBusy(false)
    if (r === 'online') setWant('')
    setNote(r === 'online' ? tr('✓ Nouveau nom réservé.', '✓ New name reserved.') : r === 'name-taken' ? tr('Ce nom est déjà pris.', 'This name is already taken.') : STATUS_TEXT[r])
  }

  if (!ownServer) return null
  const input = 'rounded-lg border-2 border-slate-700 bg-slate-800 px-3 py-1 text-sm outline-none focus:border-[var(--accent)]'
  const button = 'hud-btn rounded-lg bg-slate-700 px-3 py-1 text-sm hover:brightness-110 disabled:opacity-40'
  return (
    <>
      <h3 className="font-semibold">{tr('Ton nom en ligne', 'Your online name')}</h3>
      {name && (
        <p className="text-sm">
          <strong className="text-[var(--accent)]">{name}</strong>
          {mine && <span className="text-slate-400">{tr(' : réservé pour toi.', ': reserved for you.')}</span>}
          {taken && <span className="text-red-300">{tr(' : déjà réservé par un autre joueur ou ton autre PC.', ': already reserved by another player or your other PC.')}</span>}
        </p>
      )}
      {mine && (
        <>
          <p className="text-xs text-slate-400">
            {tr('Note ce code de récupération : sans lui, ton nom est perdu si tu changes de PC. Ne le donne à personne.', 'Write down this recovery code: without it, your name is lost if you change PC. Never share it.')}
          </p>
          <div className="flex items-center gap-2">
            <code className="select-text rounded bg-slate-950 px-2 py-1 text-sm">{seen ? showCode(mine) : '••••-••••-••••-••••'}</code>
            <button type="button" className={button} onClick={() => setSeen(!seen)}>
              {seen ? tr('Cacher', 'Hide') : tr('Voir', 'Show')}
            </button>
          </div>
        </>
      )}
      <p className="text-xs text-slate-400">
        {taken
          ? tr('Ce nom est à toi : tape-le avec son code. Sinon, tape un nouveau nom : tes amis recevront une demande.', 'This name is yours: type it with its code. Otherwise, type a new name: your friends will get a request.')
          : tr('Tu viens d’un autre PC ? Tape ton nom et son code.', 'Coming from another PC? Type your name and its code.')}
      </p>
      <div className="flex flex-wrap gap-2">
        <input className={`${input} w-40`} placeholder={tr('Nom', 'Name')} maxLength={16} value={want} onChange={(e) => setWant(e.target.value)} />
        <input className={`${input} w-52`} placeholder={tr('Code de récupération', 'Recovery code')} value={code} onChange={(e) => setCode(e.target.value)} />
        <button type="button" disabled={busy || !want || !code} className={button} onClick={() => void recover()}>
          {tr('Retrouver mon nom', 'Restore my name')}
        </button>
        {taken && (
          <button type="button" disabled={busy || !want || !!code} className={button} onClick={() => void change()}>
            {tr('Prendre ce nouveau nom', 'Use this new name')}
          </button>
        )}
      </div>
      {note && <p className="text-xs text-amber-300">{note}</p>}
    </>
  )
}
