import { MoveText, useMoveDetail } from './MoveInfo'
import { useUnysKit } from './unysKit'
import UnysShop from './unysShop'
import { useCallback, useEffect, useState, type ReactElement } from 'react'
import type { ShopView } from '@shared/shopTypes'
import { isBackKey } from './controls'
import { isConfirmKey, menuDirection } from './menuNav'
import ItemIcon from './ItemIcon'
import MenuFrame from './MenuFrame'
import { tr } from '@shared/lang/tr'

interface Props {
  items: number[] // numéros d'objets vendus (liste du boutique de la ROM)
  onClose: () => void
}

// Boutique : onglets Acheter / Vendre, quantité avec gauche/droite, Entrée pour valider.
export default function ShopScreen({ items, onClose }: Props) {
  const [view, setView] = useState<ShopView | null>(null)
  const [tab, setTab] = useState<'buy' | 'sell'>(items.length ? 'buy' : 'sell') // sans article : vente seule (Johto)
  const [sel, setSel] = useState(0)
  const [qty, setQty] = useState(1)
  const unys = useUnysKit()

  useEffect(() => {
    void window.api.getShop(items).then(setView)
  }, [items])

  const list = view ? view[tab] : []
  const cur = list[Math.min(sel, Math.max(0, list.length - 1))]

  const validate = useCallback(async () => {
    if (!cur) return
    const v = await window.api.shopAct(items, { type: tab, key: cur.key, qty })
    setView(v)
    setQty(1)
  }, [cur, items, tab, qty])

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (isBackKey(e)) {
        onClose()
        return
      }
      const dir = menuDirection(e.keyCode)
      if (dir) {
        e.preventDefault()
        if (dir === 'up' || dir === 'down') {
          setSel((s) => Math.min(list.length - 1, Math.max(0, s + (dir === 'up' ? -1 : 1))))
          setQty(1)
        } else {
          setQty((q) => Math.min(99, Math.max(1, q + (dir === 'right' ? 1 : -1))))
        }
      } else if (e.key === 'Tab') {
        e.preventDefault()
        if (!items.length || view?.unit) return
        setTab((t) => (t === 'buy' ? 'sell' : 'buy'))
        setSel(0)
        setQty(1)
      } else if (isConfirmKey(e.keyCode)) {
        e.preventDefault()
        void validate()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose, list.length, validate, items.length, view?.unit])

  const coin = view?.unit ?? '₽' // PCo au Service d'Échange de Sinnoh
  const unit = cur ? (tab === 'buy' ? cur.price : Math.floor(cur.price / 2)) : 0
  const tabBtn = (t: 'buy' | 'sell', label: string): ReactElement => (
    <button
      type="button"
      tabIndex={-1}
      onClick={() => {
        setTab(t)
        setSel(0)
        setQty(1)
      }}
      className={`rounded-xl px-3 py-1 text-sm ${tab === t ? 'bg-[var(--accent)] text-slate-900' : 'bg-slate-700 text-slate-100'}`}
    >
      {label}
    </button>
  )

  if (unys)
    return (
      <UnysShop
        kit={unys}
        list={list}
        tab={tab}
        tabs={items.length > 0 && !view?.unit}
        sel={sel}
        qty={qty}
        money={view?.money ?? 0}
        coin={coin}
        unit={unit}
        message={view?.message ?? ''}
        turnTab={() => (setTab((t) => (t === 'buy' ? 'sell' : 'buy')), setSel(0), setQty(1))}
        pick={(i) => (setSel(i), setQty(1))}
        addQty={(d) => setQty((q) => Math.min(99, Math.max(1, q + d)))}
        validate={() => void validate()}
        onClose={onClose}
      />
    )
  return (
    <MenuFrame>
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <h2 className="text-lg font-semibold">{tr('Boutique', 'Shop')}</h2>
          {items.length > 0 && tabBtn('buy', tr('Acheter', 'Buy'))}
          {!view?.unit && tabBtn('sell', tr('Vendre', 'Sell'))}
        </div>
        <div className="flex items-center gap-3">
          <span className="rounded-xl bg-slate-800 px-3 py-1 text-sm">💰 {view?.money ?? 0} {coin}</span>
          <button type="button" tabIndex={-1} onClick={onClose} className="rounded-xl bg-slate-700 px-3 py-1 text-sm hover:bg-slate-600">
            {tr('Fermer (B) · Tab : acheter/vendre · ←→ : quantité · Entrée : valider', 'Close (B) · Tab: buy/sell · ←→: quantity · Enter: confirm')}
          </button>
        </div>
      </div>
      {list.length === 0 && <p className="text-slate-400">{tab === 'buy' ? tr('Rien en vente.', 'Nothing for sale.') : tr("Tu n'as rien à vendre.", 'You have nothing to sell.')}</p>}
      <div className="flex max-w-lg min-h-0 flex-col gap-1 overflow-y-auto overflow-x-hidden">
        {list.map((l, i) => (
          <button
            key={l.key}
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur()
              setSel(i)
              setQty(1)
            }}
            className={`flex items-center gap-3 rounded-xl border-2 px-3 py-1 text-left text-sm ${
              cur === l ? 'border-[var(--accent)] bg-slate-700' : 'border-transparent bg-slate-800/60 hover:bg-slate-800'
            }`}
          >
            <ItemIcon n={l.num} />
            <span className="flex-1">{l.name}</span>
            <span className="text-slate-400">
              {tab === 'buy' ? `${l.price} ${coin}` : `${Math.floor(l.price / 2)} ₽`} · {tr('en sac', 'in bag')}: {l.owned}
            </span>
          </button>
        ))}
      </div>
      {cur && (
        <p className="text-sm text-slate-300">
          {cur.name} × {qty} = {unit * qty} {coin}
        </p>
      )}
      {cur?.tm && (
        <p className="text-sm text-slate-300">
          {cur.tm.type} · {tr('Puissance', 'Power')} {cur.tm.power || '—'} · {tr('Précision', 'Accuracy')} {cur.tm.accuracy || '—'} · PP {cur.tm.pp}
          <br />
          {cur.tm.learners.length > 0 ? tr(`Peut l'apprendre : ${cur.tm.learners.join(', ')}`, `Can learn it: ${cur.tm.learners.join(', ')}`) : tr('Personne dans ton équipe ne peut l’apprendre maintenant.', 'No one in your team can learn it now.')}
        </p>
      )}
      {cur?.tm?.id && <ShopMoveText move={cur.tm.id} />}
      {view?.message && <p className="text-[var(--accent)]">{view.message}</p>}
    </MenuFrame>
  )
}

// Effet et description de la CT choisie.
function ShopMoveText({ move }: { move: string }) {
  const d = useMoveDetail(move)
  return d ? <MoveText detail={d} className="text-sm" /> : null
}
