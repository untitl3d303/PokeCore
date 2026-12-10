import { useCallback, useEffect, useRef, useState } from 'react'
import type { EvoInfo } from '@shared/evolution'
import type { TradeOffer } from '@shared/coop/tradeProtocol'
import { initialTrade, type TradeState } from '@shared/coop/tradeState'
import { getTransport } from '../net/session'
import { getRoom, others } from '../net/coopRoom'
import { TradeService } from '../net/tradeService'
import PlayerMenu from './PlayerMenu'
import { currentLocation } from './saveLocation'
import TradeScreen from './TradeScreen'
import type { CoopLaunch } from './useCoopGame'
import { tr } from '@shared/lang/tr'

interface Props {
  coop: CoopLaunch | null | undefined
  blocked: boolean // combat, évolution... : pas de menu, propositions refusées (« occupé »)
  onOpenChange: (open: boolean) => void // fenêtre d'échange ouverte : le joueur ne bouge plus
  onEvolve: (evo: EvoInfo) => void // monstre reçu qui évolue par échange
}

const WINDOW = new Set(['open', 'cancelling', 'executing'])

// Échange entre joueurs coop : menu du clic droit sur un ami, proposition, fenêtre d'échange, message de fin.
export default function TradeLayer({ coop, blocked, onOpenChange, onEvolve }: Props) {
  const [svc, setSvc] = useState<TradeService | null>(null)
  const [st, setSt] = useState<TradeState>(initialTrade())
  const [, setTick] = useState(0) // journal / message de réconciliation changés
  const [team, setTeam] = useState<TradeOffer[] | null>(null)
  const blockedRef = useRef(blocked)
  blockedRef.current = blocked
  const evolveRef = useRef(onEvolve)
  evolveRef.current = onEvolve

  useEffect(() => {
    const t = getTransport()
    if (!coop || !t) return
    // joueurs de la partie en ce moment (coopRoom suit les arrivées), sinon ceux du lancement
    const s = new TradeService(t, () => (getRoom() ? others() : coop.players), {
      blocked: () => blockedRef.current,
      op: (req) => window.api.tradeOp(req, currentLocation()),
      onResult: (r) => r.evo && evolveRef.current(r.evo)
    })
    const off = s.subscribe(() => {
      setSt(s.state)
      setTick((n) => n + 1)
    })
    setSvc(s)
    return () => {
      off()
      s.stop()
      setSvc(null)
      setSt(initialTrade())
    }
  }, [coop])

  const open = WINDOW.has(st.phase)
  useEffect(() => {
    onOpenChange(open)
  }, [open, onOpenChange])

  // mon équipe, rechargée à chaque ouverture de la fenêtre
  useEffect(() => {
    if (st.phase !== 'open') return
    setTeam(null)
    let alive = true
    void window.api.tradeOffers().then((l) => alive && setTeam(l))
    return () => {
      alive = false
    }
  }, [st.phase === 'open' ? st.id : ''])

  // message de fin : se ferme tout seul
  useEffect(() => {
    if (st.phase !== 'closed' || !svc) return
    const timer = setTimeout(() => svc.dispatch({ kind: 'dismiss' }), 6000)
    return () => clearTimeout(timer)
  }, [st.phase, st.id, svc])

  const cancel = useCallback(() => svc?.dispatch({ kind: 'cancel' }), [svc])
  if (!svc) return null
  // monstre mis de côté par un échange coupé en route : toujours visible jusqu'à la reconnexion
  const held = svc.journal.pending.filter((p) => p.role === 'follower' && !(open && p.tx.startsWith(`${st.id}/`)))

  const banner = (text: string, buttons: { label: string; run: () => void; main?: boolean }[]) => (
    <div className="fixed left-1/2 top-16 z-[72] flex -translate-x-1/2 items-center gap-3 rounded-xl border border-slate-600 bg-slate-900/95 px-4 py-2 text-sm text-white shadow-xl">
      <span>{text}</span>
      {buttons.map((b) => (
        <button
          key={b.label}
          type="button"
          tabIndex={-1}
          onClick={b.run}
          className={`rounded-lg px-3 py-1 font-semibold ${b.main ? 'bg-[var(--accent)] text-slate-950' : 'bg-slate-700 hover:bg-slate-600'}`}
        >
          {b.label}
        </button>
      ))}
    </div>
  )

  return (
    <>
      <PlayerMenu enabled={!blocked && st.phase === 'idle'} onTrade={(p) => svc.propose(p)} />
      {st.phase === 'proposing' && banner(tr(`Proposition d'échange envoyée à ${st.peer}…`, `Trade request sent to ${st.peer}…`), [{ label: tr('Annuler', 'Cancel'), run: cancel }])}
      {st.phase === 'asked' &&
        banner(tr(`${st.peer} te propose un échange de {#Mon}.`, `${st.peer} wants to trade {#Mon} with you.`), [
          { label: tr('Accepter', 'Accept'), run: () => svc.dispatch({ kind: 'answer', ok: true }), main: true },
          { label: tr('Refuser', 'Decline'), run: () => svc.dispatch({ kind: 'answer', ok: false }) }
        ])}
      {st.phase === 'closed' && banner(st.message ?? '', [{ label: 'OK', run: () => svc.dispatch({ kind: 'dismiss' }), main: true }])}
      {st.phase !== 'closed' && svc.notice && banner(svc.notice, [{ label: 'OK', run: () => svc.dismissNotice(), main: true }])}
      {held.length > 0 && (
        <div className="pointer-events-none fixed bottom-3 left-3 z-[71] max-w-sm rounded-lg border border-amber-500/60 bg-slate-900/90 px-3 py-2 text-xs text-amber-200 shadow-lg">
          {held.map((p) => (
            <div key={p.tx}>
              {tr(`Échange en attente avec ${p.peer} : ${p.giveName} est mis de côté (échangé contre ${p.getName} ou rendu à votre prochaine connexion).`, `Trade pending with ${p.peer}: ${p.giveName} is set aside (traded for ${p.getName} or returned at your next connection).`)}
            </div>
          ))}
        </div>
      )}
      {open && (
        <TradeScreen
          state={st}
          team={team}
          onOffer={(o) => svc.dispatch({ kind: 'offer', offer: o })}
          onConfirm={() => svc.dispatch({ kind: 'confirm' })}
          onCancel={cancel}
        />
      )}
    </>
  )
}
