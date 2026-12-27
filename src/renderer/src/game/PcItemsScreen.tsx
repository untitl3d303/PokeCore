import { useUnysKit } from './unysKit'
import UnysShop from './unysShop'
import { useCallback, useEffect, useState, type ReactElement } from 'react'
import type { PcItemsView } from '@shared/pcItems'
import { isBackKey } from './controls'
import { isConfirmKey, menuDirection } from './menuNav'
import ItemIcon from './ItemIcon'
import MenuFrame from './MenuFrame'
import { tr } from '@shared/lang/tr'

interface Props {
  onClose: () => void
}

type Tab = 'withdraw' | 'deposit' | 'toss'
const TABS: Tab[] = ['withdraw', 'deposit', 'toss']

// PC du joueur (specials 249 BedroomPC / 250 PlayerPC) : onglets Retirer / Déposer / Jeter, quantité avec gauche/droite,
// Entrée pour valider, B pour éteindre (le script de la ROM éteint alors l'écran).
export default function PcItemsScreen({ onClose }: Props) {
  const [view, setView] = useState<PcItemsView | null>(null)
  const [tab, setTab] = useState<Tab>('withdraw')
  const [sel, setSel] = useState(0)
  const [qty, setQty] = useState(1)
  const unys = useUnysKit()

  useEffect(() => {
    void window.api.getPcItems().then(setView)
  }, [])

  const list = view ? (tab === 'deposit' ? view.bag : view.pc) : []
  const cur = list[Math.min(sel, Math.max(0, list.length - 1))]

  const validate = useCallback(async () => {
    if (!cur) return
    setView(await window.api.pcItemsAct({ type: tab, id: cur.id, count: Math.min(qty, cur.count) }))
    setQty(1)
  }, [cur, tab, qty])

  const pick = (t: Tab): void => {
    setTab(t)
    setSel(0)
    setQty(1)
  }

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
          setQty((q) => Math.min(cur?.count ?? 1, Math.max(1, q + (dir === 'right' ? 1 : -1))))
        }
      } else if (e.key === 'Tab') {
        e.preventDefault()
        pick(TABS[(TABS.indexOf(tab) + 1) % TABS.length])
      } else if (isConfirmKey(e.keyCode)) {
        e.preventDefault()
        void validate()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose, list.length, validate, cur, tab])

  const tabBtn = (t: Tab, label: string): ReactElement => (
    <button
      type="button"
      tabIndex={-1}
      onClick={() => pick(t)}
      className={`rounded-xl px-3 py-1 text-sm ${tab === t ? 'bg-[var(--accent)] text-slate-900' : 'bg-slate-700 text-slate-100'}`}
    >
      {label}
    </button>
  )

  const done = view?.message
  if (unys) {
    const titles: Record<Tab, string> = { withdraw: tr('Retirer', 'Withdraw'), deposit: tr('Déposer', 'Deposit'), toss: tr('Jeter', 'Toss') }
    return (
      <UnysShop
        kit={unys}
        list={list.map((l) => ({ key: l.id, num: l.num, name: l.name, price: l.count, owned: l.count }))}
        tab="buy"
        tabs
        sel={sel}
        qty={qty}
        money={0}
        coin=""
        unit={0}
        message={done === 'full' ? tr('Le PC est plein.', 'The PC is full.') : (done ?? '')}
        turnTab={() => pick(TABS[(TABS.indexOf(tab) + 1) % TABS.length])}
        pick={(i) => (setSel(i), setQty(1))}
        addQty={(d) => setQty((q) => Math.min(cur?.count ?? 1, Math.max(1, q + d)))}
        validate={() => void validate()}
        onClose={onClose}
        words={{ title: titles[TABS[(TABS.indexOf(tab) + 1) % TABS.length]], moneyLabel: titles[tab], money: `${view?.pc.length ?? 0}/${view?.capacity ?? 0}`, price: (l) => `x${l.price}`, bag: '', total: '' }}
      />
    )
  }
  return (
    <MenuFrame>
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <h2 className="text-lg font-semibold">{tr('PC du joueur', "Player's PC")}</h2>
          {tabBtn('withdraw', tr('Retirer', 'Withdraw'))}
          {tabBtn('deposit', tr('Déposer', 'Deposit'))}
          {tabBtn('toss', tr('Jeter', 'Toss'))}
        </div>
        <div className="flex items-center gap-3">
          <span className="rounded-xl bg-slate-800 px-3 py-1 text-sm">
            {view?.pc.length ?? 0} / {view?.capacity ?? 0}
          </span>
          <button type="button" tabIndex={-1} onClick={onClose} className="rounded-xl bg-slate-700 px-3 py-1 text-sm hover:bg-slate-600">
            {tr('Éteindre (B) · Tab : onglet · ←→ : quantité · Entrée : valider', 'Log off (B) · Tab: tab · ←→: quantity · Enter: confirm')}
          </button>
        </div>
      </div>
      {list.length === 0 && <p className="text-slate-400">{tab === 'deposit' ? tr('Aucun objet à déposer.', 'No items to deposit.') : tr('Aucun objet dans le PC.', 'No items in the PC.')}</p>}
      <div className="flex max-w-lg min-h-0 flex-col gap-1 overflow-y-auto overflow-x-hidden">
        {list.map((l, i) => (
          <button
            key={l.id}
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
            <span className="text-slate-400">× {l.count}</span>
          </button>
        ))}
      </div>
      {cur && (
        <p className="text-sm text-slate-300">
          {cur.name} × {Math.min(qty, cur.count)}
        </p>
      )}
      {done && <p className="text-[var(--accent)]">{done === 'full' ? tr('Le PC est plein.', 'The PC is full.') : done}</p>}
    </MenuFrame>
  )
}
