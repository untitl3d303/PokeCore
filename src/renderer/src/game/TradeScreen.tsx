import { useEffect, useState } from 'react'
import type { TradeOffer } from '@shared/coop/tradeProtocol'
import type { TradeState } from '@shared/coop/tradeState'
import { ableDuringTrade } from '@shared/coop/reconcile'
import { tr } from '@shared/lang/tr'
import { formOf } from '@shared/unown'
import { EGG_DEX } from '@shared/team'

interface Props {
  state: TradeState
  team: TradeOffer[] | null // mon équipe (null = chargement)
  onOffer: (o: TradeOffer | null) => void
  onConfirm: () => void
  onCancel: () => void
}

// Sprite de face de la ROM du joueur (même pour le monstre de l'autre : chacun voit avec sa ROM).
function MonCard({ title, offer, ok }: { title: string; offer: TradeOffer | null; ok: boolean }) {
  const [src, setSrc] = useState<string | null>(null)
  useEffect(() => {
    setSrc(null)
    if (!offer) return
    let alive = true
    void window.api.getBattleSprites(offer.egg ? EGG_DEX : offer.dex, offer.egg ? false : offer.shiny, { form: offer.egg ? 0 : formOf(offer.dex, offer.mon) }).then((s) => alive && setSrc(s.front)).catch(() => undefined)
    return () => {
      alive = false
    }
  }, [offer?.dex, offer?.shiny, offer?.egg])
  return (
    <div className={`flex w-48 flex-col items-center gap-1 rounded-xl border p-3 ${ok ? 'border-emerald-400' : 'border-slate-600'} bg-slate-800/80`}>
      <div className="text-xs font-semibold uppercase tracking-wide text-slate-400">{title}</div>
      <div className="flex h-32 w-32 items-center justify-center">
        {offer && src && <img src={src} alt="" className="h-32 w-32" style={{ imageRendering: 'pixelated' }} />}
        {!offer && <span className="text-sm text-slate-500">{tr('Pas encore choisi', 'Not chosen yet')}</span>}
      </div>
      <div className="h-5 text-sm font-semibold">
        {offer ? `${offer.name}${offer.egg ? '' : ` ${tr('N.', 'Lv.')}${offer.level}`}${offer.shiny ? ' ★' : ''}` : ''}
      </div>
      <div className={`h-4 text-xs ${ok ? 'text-emerald-400' : 'text-slate-500'}`}>{ok ? tr('✓ Validé', '✓ Confirmed') : ''}</div>
    </div>
  )
}

// Fenêtre d'échange (ouverte chez les deux joueurs) : choisir son monstre, voir celui de l'autre, valider ou annuler.
export default function TradeScreen({ state, team, onOffer, onConfirm, onCancel }: Props) {
  const busy = state.phase !== 'open'
  const locked = busy || (!state.leader && (state.myOk || !!state.preparing)) // suiveur validé : il ne peut plus qu'annuler
  const party = (team ?? []).map((o) => ({ uid: o.uid, currentHp: o.able ? 1 : 0, egg: o.egg ? 1 : undefined }))
  const able = !state.mine || ableDuringTrade(party, state.mine.uid)
  const canConfirm = !busy && !!state.mine && !!state.theirs && !state.myOk && !state.preparing && able

  // Échap = Annuler (avant que le jeu n'ouvre ses réglages)
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key !== 'Escape') return
      e.stopPropagation()
      e.preventDefault()
      onCancel()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [onCancel])

  const status =
    state.phase === 'executing'
      ? tr('Échange en cours…', 'Trading…')
      : state.phase === 'cancelling'
        ? tr('Annulation…', 'Cancelling…')
        : !able
          ? tr('Garde au moins un autre {#Mon} en état de combattre dans ton équipe.', 'Keep at least one other {#Mon} able to battle in your team.')
          : state.message
            ? state.message
          : state.preparing
            ? tr('Validation…', 'Confirming…')
          : state.myOk && !state.theirOk
            ? tr(`En attente de la validation de ${state.peer}…`, `Waiting for ${state.peer} to confirm…`)
            : !state.theirs
              ? tr(`${state.peer} choisit son {#Mon}…`, `${state.peer} is choosing a {#Mon}…`)
              : ''

  return (
    <div className="fixed inset-0 z-[75] flex items-center justify-center bg-black/70 text-white">
      <div className="flex max-h-[90vh] max-w-[96vw] flex-col gap-4 overflow-y-auto rounded-2xl border border-slate-600 bg-slate-900 p-5 shadow-2xl">
        <h2 className="text-lg font-bold">{tr(`Échange avec ${state.peer}`, `Trade with ${state.peer}`)}</h2>
        <div className="flex flex-wrap justify-center gap-5">
          <div className="flex w-52 flex-col gap-1 overflow-y-auto">
            <div className="text-xs font-semibold uppercase tracking-wide text-slate-400">{tr('Ton équipe', 'Your team')}</div>
            {!team && <span className="text-sm text-slate-500">{tr('Chargement…', 'Loading…')}</span>}
            {team?.map((o) => (
              <button
                key={o.uid}
                type="button"
                tabIndex={-1}
                disabled={locked}
                onClick={() => onOffer(state.mine?.uid === o.uid ? null : o)}
                className={`flex justify-between rounded-lg px-2 py-1 text-left text-sm ${state.mine?.uid === o.uid ? 'bg-[var(--accent)] text-white' : 'bg-slate-800 text-slate-100 hover:bg-slate-700'} disabled:opacity-60`}
              >
                <span>{o.name}</span>
                <span className="text-slate-300">{o.egg ? '' : `${tr('N.', 'Lv.')}${o.level}`}{!o.able && !o.egg ? tr(' K.O.', ' FNT') : ''}</span>
              </button>
            ))}
          </div>
          <div className="flex gap-5">
            <MonCard title={tr('Tu donnes', 'You give')} offer={state.mine} ok={state.myOk} />
            <div className="self-center text-2xl text-slate-400">⇄</div>
            <MonCard title={tr(`${state.peer} donne`, `${state.peer} gives`)} offer={state.theirs} ok={state.theirOk} />
          </div>
        </div>
        <div className={`h-5 text-sm ${able ? 'text-slate-300' : 'text-rose-400'}`}>{status}</div>
        <div className="flex justify-end gap-2">
          <button
            type="button"
            tabIndex={-1}
            onClick={onCancel}
            disabled={state.phase === 'executing' || state.phase === 'cancelling'}
            className="rounded-lg bg-slate-700 px-4 py-1.5 text-sm font-semibold hover:bg-slate-600 disabled:opacity-50"
          >
            {tr('Annuler', 'Cancel')}
          </button>
          <button
            type="button"
            tabIndex={-1}
            onClick={onConfirm}
            disabled={!canConfirm}
            className="rounded-lg bg-[var(--accent)] px-4 py-1.5 text-sm font-semibold text-slate-950 hover:brightness-110 disabled:opacity-50"
          >
            {tr('Valider l’échange', 'Confirm trade')}
          </button>
        </div>
      </div>
    </div>
  )
}
