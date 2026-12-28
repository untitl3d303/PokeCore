import { MoveText, useMoveDetail } from './MoveInfo'
import { useUnysKit } from './unysKit'
import UnysShop from './unysShop'
import { useCallback, useEffect, useRef, useState, type ReactElement } from 'react'
import { maxQty, sellPrice } from '@shared/shop'
import type { ShopView } from '@shared/shopTypes'
import { isBackKey } from './controls'
import { isConfirmKey, menuDirection, moveCursor } from './menuNav'
import ItemIcon from './ItemIcon'
import MenuFrame from './MenuFrame'
import './shop.css'
import { tr } from '@shared/lang/tr'

interface Props {
  items: number[] // numéros d'objets vendus (liste du boutique de la ROM)
  onClose: () => void
}

const COLS = 3
const TENS = { left: -1, right: 1, up: 10, down: -10 } as const

// Boutique (maquette validée) : fenêtre 16:9, objets en rayon sur 3 colonnes, panneau d'achat à droite.
// Flèches = objet ; Entrée = quantité (←→ de 1, ↑↓ de 10), Entrée de nouveau = valider, B = retour aux objets.
// Blanc 2 en HUD ROM garde l'écran et les touches de sa console (UnysShop).
export default function ShopScreen({ items, onClose }: Props) {
  const [view, setView] = useState<ShopView | null>(null)
  const [tab, setTab] = useState<'buy' | 'sell'>(items.length ? 'buy' : 'sell') // sans article : vente seule (Johto)
  const [sel, setSel] = useState(0)
  const [qty, setQty] = useState(1)
  const [asking, setAsking] = useState(false) // les flèches règlent la quantité
  const [done, setDone] = useState('') // dernier achat ou vente réussi
  const curRow = useRef<HTMLButtonElement>(null)
  const unys = useUnysKit()

  useEffect(() => {
    void window.api.getShop(items).then(setView)
  }, [items])

  const list = view ? view[tab] : []
  const at = Math.min(sel, Math.max(0, list.length - 1)) // vendre le dernier d'une pile raccourcit la liste
  const cur = list[at]
  const unit = cur ? (tab === 'buy' ? cur.price : sellPrice(cur.price)) : 0
  const most = cur ? maxQty(tab, unit, view?.money ?? 0, cur.owned) : 1
  const pick = useCallback((i: number, ask = false): void => {
    setSel(i)
    setQty(1)
    setAsking(ask)
    setDone('')
    setView((v) => v && { ...v, message: undefined })
  }, [])
  const turn = useCallback((t: 'buy' | 'sell'): void => {
    setTab(t)
    pick(0)
  }, [pick])
  const addQty = (d: number): void => {
    setAsking(true)
    setDone('')
    setQty((q) => Math.min(most, Math.max(1, q + d)))
  }
  useEffect(() => void curRow.current?.scrollIntoView({ block: 'nearest' }), [at, tab])

  const validate = useCallback(async () => {
    if (!cur) return
    setAsking(false) // tout de suite : une deuxième Entrée pendant l'achat ne rachète pas
    const v = await window.api.shopAct(items, { type: tab, key: cur.key, qty })
    setView(v)
    setQty(1)
    setDone(v.message ? '' : `${tab === 'buy' ? tr('Acheté', 'Bought') : tr('Vendu', 'Sold')} : ${cur.name} ×${qty}`)
  }, [cur, items, tab, qty])

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (isBackKey(e)) {
        if (asking && !unys) {
          setAsking(false)
          setQty(1)
        } else onClose()
        return
      }
      const dir = menuDirection(e.keyCode)
      if (dir) {
        e.preventDefault()
        if (!unys) {
          if (asking) addQty(TENS[dir])
          else if (list.length) pick(moveCursor(at, dir, list.length, COLS))
        } else if (dir === 'up' || dir === 'down') {
          setSel((s) => Math.min(list.length - 1, Math.max(0, s + (dir === 'up' ? -1 : 1))))
          setQty(1)
        } else {
          setQty((q) => Math.min(99, Math.max(1, q + (dir === 'right' ? 1 : -1))))
        }
      } else if (e.key === 'Tab') {
        e.preventDefault()
        if (!items.length || view?.unit) return
        turn(tab === 'buy' ? 'sell' : 'buy')
      } else if (isConfirmKey(e.keyCode)) {
        e.preventDefault()
        if (e.repeat) return // touche gardée enfoncée : jamais d'achat en rafale
        if (unys || asking) void validate()
        else if (cur) {
          setAsking(true)
          setDone('')
        }
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const coin = view?.unit ?? '₽' // PCo au Service d'Échange de Sinnoh
  const tabBtn = (t: 'buy' | 'sell', label: string): ReactElement => (
    <button
      type="button"
      tabIndex={-1}
      aria-pressed={tab === t}
      onClick={(e) => {
        e.currentTarget.blur()
        turn(t)
      }}
      className="shop-tab"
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
        turnTab={() => turn(tab === 'buy' ? 'sell' : 'buy')}
        pick={(i) => (setSel(i), setQty(1))}
        addQty={(d) => setQty((q) => Math.min(99, Math.max(1, q + d)))}
        validate={() => void validate()}
        onClose={onClose}
      />
    )
  const sum = (n: number): string => `${n.toLocaleString(tr('fr-FR', 'en-US'))} ${tab === 'buy' ? coin : '₽'}`
  const poor = tab === 'buy' && !!cur && unit > (view?.money ?? 0)
  const verb = tab === 'buy' ? tr('Acheter', 'Buy') : tr('Vendre', 'Sell')
  return (
    <MenuFrame wide className="shop">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-4">
          <h2 className="text-xl font-semibold tracking-wide">{tr('Boutique', 'Shop')}</h2>
          <div>
            {items.length > 0 && tabBtn('buy', tr('Acheter', 'Buy'))}
            {!view?.unit && tabBtn('sell', tr('Vendre', 'Sell'))}
          </div>
        </div>
        <div className="flex items-center gap-4">
          <span className="text-xl font-semibold tabular-nums">
            {(view?.money ?? 0).toLocaleString(tr('fr-FR', 'en-US'))} {coin}
          </span>
          <button type="button" tabIndex={-1} onClick={onClose} className="menu-x shrink-0">
            ✕
          </button>
        </div>
      </div>
      <div className="flex min-h-0 flex-1 gap-4">
        <div className="shop-shelf">
          {view && list.length === 0 && (
            <p className="col-span-3 p-2 text-slate-400">{tab === 'buy' ? tr('Rien en vente.', 'Nothing for sale.') : tr("Tu n'as rien à vendre.", 'You have nothing to sell.')}</p>
          )}
          {list.map((l, i) => {
            const price = tab === 'buy' ? l.price : sellPrice(l.price)
            return (
              <button
                key={l.key}
                ref={i === at ? curRow : undefined}
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur()
                  pick(i, true)
                }}
                className={`shop-item${i === at ? ' sel' : ''}${tab === 'buy' && price > (view?.money ?? 0) ? ' poor' : ''}`}
              >
                <ItemIcon n={l.num} size={48} />
                <span className="min-w-0 flex-1">
                  <span className="nm">{l.name}</span>
                  <span className="pr">{sum(price)}</span>
                </span>
                {l.owned > 0 && <span className="own">×{l.owned}</span>}
              </button>
            )
          })}
        </div>
        {cur && (
          <div className="shop-side">
            <div className="flex shrink-0 justify-center pb-3">
              <ItemIcon n={cur.num} size={96} />
            </div>
            <div className="text-[22px] font-semibold leading-tight">{cur.name}</div>
            <div className="shop-text">
              {cur.tm && (
                <p className="text-slate-400">
                  {cur.tm.type} · {tr('Puissance', 'Power')} {cur.tm.power || '—'} · {tr('Précision', 'Accuracy')} {cur.tm.accuracy || '—'} · PP {cur.tm.pp}
                </p>
              )}
              {cur.tm?.id ? <ShopMoveText move={cur.tm.id} /> : cur.desc && <p>{cur.desc.split('\n').join(' ')}</p>}
              {cur.tm && (
                <p className="mt-2 text-slate-400">
                  {cur.tm.learners.length > 0 ? tr(`Peut l'apprendre : ${cur.tm.learners.join(', ')}`, `Can learn it: ${cur.tm.learners.join(', ')}`) : tr('Personne dans ton équipe ne peut l’apprendre maintenant.', 'No one in your team can learn it now.')}
                </p>
              )}
            </div>
            <div className="shop-line">
              <span>{tr('Dans ton sac', 'In your bag')}</span>
              <b>{cur.owned}</b>
            </div>
            <div className={`shop-qty${asking ? ' on' : ''}`}>
              <button type="button" tabIndex={-1} aria-label={tr('Moins', 'Less')} onClick={(e) => (e.currentTarget.blur(), addQty(-1))}>
                −
              </button>
              <span>{qty}</span>
              <button type="button" tabIndex={-1} aria-label={tr('Plus', 'More')} onClick={(e) => (e.currentTarget.blur(), addQty(1))}>
                +
              </button>
            </div>
            <div className="shop-line tot">
              <span>{tr('Total', 'Total')}</span>
              <b>{sum(unit * qty)}</b>
            </div>
            <button type="button" tabIndex={-1} onClick={(e) => (e.currentTarget.blur(), void validate())} className={`shop-go${poor ? ' no' : ''}`}>
              {verb}
            </button>
            <p className="shop-msg">{view?.message || done || (poor ? tr("Tu n'as pas assez d'argent.", "You don't have enough money.") : '')}</p>
          </div>
        )}
      </div>
      <p className="text-xs text-slate-400">
        {asking
          ? tr('←→ quantité · ↑↓ de 10 en 10 · Entrée valider · B retour', '←→ quantity · ↑↓ by 10 · Enter confirm · B back')
          : items.length > 0 && !view?.unit
            ? tr('Flèches : choisir · Entrée : quantité · Tab : acheter / vendre · B : fermer', 'Arrows: choose · Enter: quantity · Tab: buy / sell · B: close')
            : tr('Flèches : choisir · Entrée : quantité · B : fermer', 'Arrows: choose · Enter: quantity · B: close')}
      </p>
    </MenuFrame>
  )
}

// Effet et description de la CT choisie.
function ShopMoveText({ move }: { move: string }) {
  const d = useMoveDetail(move)
  return d ? <MoveText detail={d} /> : null
}
