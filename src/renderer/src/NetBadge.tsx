import { useEffect, useState } from 'react'
import { getFriends, STATUS_TEXT, useNet } from './net/session'
import { tr } from '@shared/lang/tr'

// Invitations reçues + demandes d'ami en attente : pastille du bouton « Amis ».
export function useFriendAlerts(): number {
  const net = useNet()
  const svc = getFriends()
  const [, setTick] = useState(0)
  useEffect(() => svc?.subscribe(() => setTick((n) => n + 1)), [svc])
  return net.invites.length + (svc?.entries().filter((e) => e.status === 'pending-in').length ?? 0)
}

// Bouton « Amis » de l'en-tête (lanceur, salon coop), avec le nombre de choses en attente.
export function FriendsButton({ onClick, className }: { onClick: () => void; className?: string }) {
  const waiting = useFriendAlerts()
  return (
    <button type="button" tabIndex={-1} onClick={onClick} className={className ?? 'hud-btn flex items-center gap-1.5 rounded-full bg-slate-800 px-3 py-1 text-sm hover:bg-slate-700'}>
      {tr('Amis', 'Friends')}
      {waiting > 0 && <span className="ml-1 rounded-full bg-[var(--accent)] px-1.5 text-xs font-bold text-slate-950">{waiting}</span>}
    </button>
  )
}

// Case « réseau » de la bande du haut : icône signal en barres + nom. En ligne : case éclairée en vert ;
// hors ligne : case teintée de rouge et réseau barré. Texte complet au survol.
export function NetCell() {
  const net = useNet()
  const on = net.status === 'online'
  const full = on ? tr(`En ligne · ${net.username}`, `Online · ${net.username}`) : net.status === 'reconnecting' ? tr('Hors ligne · reconnexion…', 'Offline · reconnecting…') : net.status === 'name-taken' ? STATUS_TEXT['name-taken'] : tr('Hors ligne', 'Offline')
  return (
    <span title={full} className={`hud-cell hud-net ${on ? 'is-on' : 'is-off'}`}>
      <span className="hud-bars" aria-hidden>
        <i />
        <i />
        <i />
        <i />
      </span>
      <span className="min-w-0 truncate">{net.username || '—'}</span>
    </span>
  )
}

// Roue dentée des Paramètres (icône dessinée, couleur des textes).
export function GearIcon() {
  return (
    <svg className="hud-gear" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden>
      <path d="M12 2.5l1.6 2.3 2.7-.7.8 2.7 2.7.8-.7 2.7 2.3 1.6-2.3 1.6.7 2.7-2.7.8-.8 2.7-2.7-.7L12 21.5l-1.6-2.3-2.7.7-.8-2.7-2.7-.8.7-2.7L2.5 12l2.3-1.6-.7-2.7 2.7-.8.8-2.7 2.7.7z" />
      <circle cx="12" cy="12" r="3.4" />
    </svg>
  )
}
