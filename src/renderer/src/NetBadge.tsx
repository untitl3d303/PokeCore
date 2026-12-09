import { useEffect, useState } from 'react'
import { getFriends, useNet } from './net/session'
import { tr } from '@shared/lang/tr'

// Signe du réseau : en ligne (vert) / hors ligne.
// Avec onClick (lanceur) : bouton qui ouvre la fenêtre « En ligne », avec le nombre de demandes en attente.
export default function NetBadge({ onClick }: { onClick?: () => void }) {
  const net = useNet()
  const svc = getFriends()
  const [, setTick] = useState(0)
  useEffect(() => svc?.subscribe(() => setTick((n) => n + 1)), [svc])
  const on = net.status === 'online'
  const waiting = onClick ? net.invites.length + (svc?.entries().filter((e) => e.status === 'pending-in').length ?? 0) : 0
  const title = on ? tr(`Ton nom en ligne : ${net.username}`, `Your online name: ${net.username}`) : tr('Pas de connexion : reconnexion automatique', 'No connection: reconnecting automatically')
  const className = `flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs ${on ? 'border-emerald-500/60 bg-emerald-500/20 text-emerald-300' : 'border-transparent bg-slate-800 text-slate-300'}`
  const content = (
    <>
      <span className={`inline-block h-2.5 w-2.5 rounded-full ${on ? 'bg-emerald-400' : 'bg-rose-500'}`} />
      {on ? tr(`En ligne · ${net.username}`, `Online · ${net.username}`) : net.status === 'reconnecting' ? tr('Hors ligne · reconnexion…', 'Offline · reconnecting…') : tr('Hors ligne', 'Offline')}
      {waiting > 0 && <span className="rounded-full bg-[var(--accent)] px-1.5 font-bold text-slate-950">{waiting}</span>}
    </>
  )
  if (!onClick) {
    return (
      <span title={title} className={className}>
        {content}
      </span>
    )
  }
  return (
    <button type="button" tabIndex={-1} title={title} onClick={onClick} className={`${className} hover:brightness-125`}>
      {content}
    </button>
  )
}
