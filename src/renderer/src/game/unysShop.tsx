// Boutique de Blanc 2 : ShopScreen garde les articles, le clavier et les achats.
import { useEffect, useState } from 'react'
import { unysShopScene, UNYS_SHOP_ROWS } from '@shared/unysShopScene'
import { tr } from '@shared/lang/tr'
import { useImages } from './DsScreen'
import UnysView from './unysView'
import type { UnysSkinKit } from './unysKit'

interface Line {
  key: string | number
  num: number
  name: string
  price: number
  owned: number
  tm?: { type: string; power: number; accuracy: number; pp: number; learners: string[] }
}

interface Props {
  kit: UnysSkinKit
  list: Line[]
  tab: 'buy' | 'sell'
  tabs: boolean
  sel: number
  qty: number
  money: number
  coin: string
  unit: number
  message: string
  turnTab: () => void
  pick: (i: number) => void
  addQty: (d: number) => void
  validate: () => void
  onClose: () => void
  /** PC des objets : ses propres mots à la place de ceux de la boutique. */
  words?: { title: string; moneyLabel: string; money: string; price: (l: Line) => string; bag: string; total: string }
}

export default function UnysShop(p: Props) {
  const cur = p.list[Math.min(p.sel, p.list.length - 1)]
  const [url, setUrl] = useState<{ n: number; u: string | null }>({ n: -1, u: null })
  useEffect(() => {
    if (cur) void window.api.getItemIcon(cur.num).then((u) => setUrl({ n: cur.num, u }), () => null)
  }, [cur?.num]) // eslint-disable-line react-hooks/exhaustive-deps
  const [icon] = useImages([url.u])
  // comme sur la console : la fenêtre de quantité (et « Sac : n ») n'apparaît qu'une fois l'article choisi
  const [asking, setAsking] = useState(false)
  useEffect(() => setAsking(false), [p.sel, p.tab])
  const open = Boolean(cur) && (asking || p.qty > 1)
  const tm = cur?.tm
  const info = p.message || (tm ? `${tm.type}  ${tr('Puiss.', 'Power')} ${tm.power || '—'}  ${tr('Préc.', 'Acc.')} ${tm.accuracy || '—'}  PP ${tm.pp}\n${tm.learners.join(', ')}` : (cur?.name ?? (p.tab === 'buy' ? tr('Rien en vente.', 'Nothing for sale.') : tr("Tu n'as rien à vendre.", 'You have nothing to sell.'))))
  const scene = unysShopScene(p.kit, p.kit.art.more, p.kit.frame, {
    moneyLabel: p.words?.moneyLabel ?? tr('Argent', 'Money'),
    money: p.words?.money ?? `${p.money} ${p.coin}`,
    other: p.tabs ? (p.words?.title ?? (p.tab === 'buy' ? tr('Vendre', 'Sell') : tr('Acheter', 'Buy'))) : '',
    items: p.list.map((l) => ({ name: l.name, price: p.words?.price(l) ?? (p.tab === 'buy' ? `${l.price} ${p.coin}` : `${Math.floor(l.price / 2)} ₽`) })),
    sel: p.sel,
    icon: url.n === cur?.num ? (icon ?? undefined) : undefined,
    bag: open ? (p.words ? p.words.bag : `${tr('Sac', 'Bag')} : ${cur!.owned}`) : '',
    qty: open ? `x${p.qty}` : '',
    total: p.words?.total ?? (cur ? `${p.unit * p.qty} ${p.coin}` : ''),
    info,
    back: tr('Retour', 'Back')
  })
  const run = (i: number): void => {
    const k = i - UNYS_SHOP_ROWS
    if (k < 0) {
      if (scene.first + i === p.sel) setAsking(true)
      else p.pick(scene.first + i)
    } else [p.turnTab, () => p.addQty(-1), () => p.addQty(1), () => (setAsking(false), p.validate()), () => (open ? (setAsking(false), p.addQty(1 - p.qty)) : p.onClose())][k]()
  }
  return (
    <div className="contents" onWheel={(e) => p.list.length && p.pick(Math.min(p.list.length - 1, Math.max(0, p.sel + (e.deltaY > 0 ? 1 : -1))))}>
      <UnysView scene={scene} labels={[...p.list.slice(scene.first, scene.first + UNYS_SHOP_ROWS).map((l) => l.name), '', '', '', '', '', '', '', ''].slice(0, UNYS_SHOP_ROWS).concat(tr('Onglet', 'Tab'), tr('Moins', 'Less'), tr('Plus', 'More'), tr('Valider', 'Confirm'), tr('Fermer', 'Close'))} onPick={run} onClose={p.onClose} />
    </div>
  )
}
