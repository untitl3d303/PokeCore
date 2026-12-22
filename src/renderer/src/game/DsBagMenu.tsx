import { useEffect, useState } from 'react'
import type { BattleUi } from '@shared/battleUi'
import { bagCategories } from '@shared/battleBag'
import type { MenuScreens } from '@shared/menuScreens'
import { BAG_MENU, bagList, bagMenu, bagUse, LIST, moveOn, POCKET_PAGE, type DsItem, type DsMenuSkin, type DsScene } from '@shared/dsMenus'
import type { DsPocket } from '@shared/dsUi'
import { tr } from '@shared/lang/tr'
import { audio } from '../audio'
import DsScreen, { useDsKeys, useImages } from './DsScreen'
import { useDsSkin } from './dsSkin'

// Sac de Platine pendant un combat (mêmes propriétés que RomBagMenu : `ui` et `menus` ne servent pas ici).
interface Row { key: string; name: string; count: number; num?: number }
interface Props {
  ui: BattleUi
  menus: MenuScreens
  balls: Row[]
  items: Row[]
  onUse: (key: string) => void
  onBack: () => void
}

type Info = { icon: string | null; desc: string }
type DsApi = { getDsItem?: (num: number) => Promise<Info | null> }

// Icône et description d'un objet : celles de Platine si le canal existe, sinon celles du jeu en cours.
async function infoOf(num: number, desc: string): Promise<Info> {
  const ds = await Promise.resolve((window.api as unknown as DsApi).getDsItem?.(num)).catch(() => null)
  return { icon: ds?.icon ?? (await window.api.getItemIcon(num).catch(() => null)), desc: ds?.desc || desc }
}

let lastPocket = 0 // la console garde le curseur sur la dernière poche
let lastUsed: string | null = null // « Dernier objet utilisé »

export default function DsBagMenu(props: Props) {
  const skin = useDsSkin() as DsMenuSkin | null | undefined
  return skin?.menus ? <Bag {...props} skin={skin} /> : null
}

function Bag({ skin, balls, items, onUse, onBack }: Props & { skin: DsMenuSkin }) {
  const [pocket, setPocket] = useState<DsPocket | null>(null)
  const [using, setUsing] = useState<string | null>(null)
  const [page, setPage] = useState(0)
  const [cursor, setCursor] = useState(lastPocket)
  const [nums, setNums] = useState<Record<string, { num: number; desc?: string }> | null>(null)
  const [info, setInfo] = useState<Record<string, Info>>({})

  useEffect(() => {
    let alive = true
    void window.api.getBag().then(async (all) => {
      if (!alive) return
      const byKey = Object.fromEntries(all.map((e) => [e.id, { num: e.num, desc: e.desc }]))
      setNums(byKey)
      for (const r of [...balls, ...items]) {
        const num = r.num ?? byKey[r.key]?.num
        if (num !== undefined) void infoOf(num, byKey[r.key]?.desc ?? '').then((i) => alive && setInfo((o) => ({ ...o, [r.key]: i })))
      }
    })
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // un objet sans catégorie (poupée de fuite...) va avec les objets de combat
  const inPocket = (p: DsPocket): Row[] =>
    p === 'balls'
      ? balls
      : items.filter((r) => {
          const num = r.num ?? nums?.[r.key]?.num ?? -1
          const c = bagCategories(num)
          return c.length ? c.includes(p) : p === 'battle'
        })
  const all = [...balls, ...items]
  const images = useImages(all.map((r) => info[r.key]?.icon))
  const look = (r: Row): DsItem => ({ name: r.name, count: r.count, icon: images[all.indexOf(r)] })

  const names: Record<DsPocket, string[]> = {
    hp: [tr('SOINS', 'HP/PP'), tr('PV/PP', 'RESTORE')],
    balls: [tr('{#BALL}S', '{#BALL}S')],
    status: [tr('SOINS', 'STATUS'), tr('STATUT', 'HEALERS')],
    battle: [tr('OBJETS COMBAT', 'BATTLE ITEMS')]
  }
  const rows = pocket ? inPocket(pocket) : []
  const pages = Math.max(1, Math.ceil(rows.length / POCKET_PAGE))
  const at = Math.min(page, pages - 1)
  const shown = rows.slice(at * POCKET_PAGE, (at + 1) * POCKET_PAGE)
  const chosen = rows.find((r) => r.key === using)
  const recent = all.find((r) => r.key === lastUsed)

  const base: DsScene =
    pocket && chosen
      ? bagUse(skin, pocket, look(chosen), info[chosen.key]?.desc ?? '', tr('UTILIS.', 'USE'), cursor)
      : pocket
        ? bagList(skin, pocket, shown.map(look), at, pages, pocket === 'battle' ? [tr('OBJ. COMBAT', 'BATTLE ITEMS')] : names[pocket], cursor)
        : bagMenu(skin, names, recent ? { item: look(recent), text: tr('Dernier objet utilisé', 'Item used last') } : null, cursor)

  const openPocket = (p: DsPocket): void => {
    lastPocket = BAG_MENU.indexOf(p)
    const empty = !inPocket(p).length
    setPocket(p)
    setPage(0)
    setCursor(empty ? LIST.back : 0)
  }
  const turn = (by: number): void => {
    if (pages < 2) return
    setPage((at + by + pages) % pages)
    audio.se('select')
    setCursor(by < 0 ? LIST.prev : LIST.next)
  }
  const back = (): void => {
    if (chosen) {
      setUsing(null)
      setCursor(Math.max(0, shown.indexOf(chosen)))
    } else if (pocket) {
      setPocket(null)
      setCursor(lastPocket)
    } else onBack()
  }
  const pick = (i: number): void => {
    audio.se('select')
    if (chosen) {
      if (i !== 0) return back()
      lastUsed = chosen.key
      onUse(chosen.key)
    } else if (pocket) {
      if (i === LIST.back) back()
      else if (i === LIST.prev || i === LIST.next) turn(i === LIST.prev ? -1 : 1)
      else if (shown[i]) {
        setUsing(shown[i].key)
        setCursor(0)
      }
    } else if (i === 5) onBack()
    else if (i === 4) {
      const p = recent && (['hp', 'balls', 'status', 'battle'] as const).find((v) => inPocket(v).includes(recent))
      if (!recent || !p) return
      setPocket(p)
      setPage(Math.floor(inPocket(p).indexOf(recent) / POCKET_PAGE))
      setUsing(recent.key)
      setCursor(0)
    } else openPocket(BAG_MENU[i])
  }

  useDsKeys({
    dir: (d) => {
      const next = moveOn(base.boxes, cursor, d)
      // au bord de la liste, gauche et droite changent de page
      if (next === cursor && pocket && !chosen && (d === 'left' || d === 'right')) return turn(d === 'left' ? -1 : 1)
      if (next !== cursor) audio.se('select')
      setCursor(next)
    },
    confirm: () => pick(cursor),
    back,
    digit: (n) => pocket && !chosen && n <= shown.length && pick(n - 1)
  })

  const labels = chosen
    ? [tr('UTILIS.', 'USE'), tr('Retour', 'Back')]
    : pocket
      ? [0, 1, 2, 3, 4, 5].map((i) => shown[i]?.name ?? '').concat(tr('Page précédente', 'Previous page'), tr('Page suivante', 'Next page'), tr('Retour', 'Back'))
      : BAG_MENU.map((p) => names[p].join(' ')).concat(recent?.name ?? '', tr('Retour', 'Back'))
  return (
    <div className="contents" onWheel={(e) => pocket && !chosen && turn(e.deltaY > 0 ? 1 : -1)}>
      <DsScreen scene={base} labels={labels} onHover={setCursor} onPick={pick} />
    </div>
  )
}
