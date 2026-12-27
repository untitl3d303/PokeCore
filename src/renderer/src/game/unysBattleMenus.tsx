// Sac et Équipe de Blanc 2 pendant un combat (mêmes propriétés que RomBagMenu et RomPartyMenu).
import { isBackKey } from './controls'
import { menuDirection, isConfirmKey } from './menuNav'
import UnysLearn from './unysLearn'
import { type MoveLearnMove } from '@shared/moveLearn'
import UnysBattleSummary from './unysBattleSummary'
import { useRef, useEffect, useState } from 'react'
import type { PartyMember } from '@shared/battle'
import { bagCategories } from '@shared/battleBag'
import { cut, type Img } from '@shared/dsImg'
import type { DsStatus } from '@shared/dsUi'
import { moveOn, type Dir } from '@shared/dsMenus'
import { tr } from '@shared/lang/tr'
import { unysBattleList, unysBattleParty, unysBattlePockets, unysBattlePp, unysBattleSelect, unysBattleUse, UNYS_BATTLE_PAGE, type UnysBattleItem, type UnysBattleMon } from '@shared/unysBattleMenus'
import type { UnysScene } from '@shared/unysMenus'
import { audio } from '../audio'
import { useDsKeys, useImages } from './DsScreen'
import UnysView from './unysView'
import type { UnysSkinKit } from './unysKit'

interface Row { key: string; name: string; count: number; num?: number }
const POCKETS = ['hp', 'status', 'balls', 'battle'] as const
type Pocket = (typeof POCKETS)[number]

let lastPocket = 0 // la console garde le curseur sur la dernière poche
let lastUsed: string | null = null

/** Clavier et dessin d'un écran : les flèches vont à la case voisine. */
function Screen({ scene, labels, cursor, setCursor, pick, back, turn }: { scene: UnysScene; labels: string[]; cursor: number; setCursor: (i: number) => void; pick: (i: number) => void; back: () => void; turn?: (by: number) => void }) {
  useDsKeys({
    dir: (d: Dir) => {
      const next = moveOn(scene.boxes, cursor, d)
      if (next === cursor && turn && (d === 'left' || d === 'right')) return turn(d === 'left' ? -1 : 1)
      if (next !== cursor) audio.se('select')
      setCursor(next)
    },
    confirm: () => scene.boxes[cursor] && pick(cursor),
    back
  })
  return <UnysView scene={scene} labels={labels} onPick={pick} onClose={back} />
}

export function UnysBattleBag({ kit, balls, items, onUse, onBack }: { kit: UnysSkinKit; balls: Row[]; items: Row[]; onUse: (key: string) => void; onBack: () => void }) {
  const [pocket, setPocket] = useState<Pocket | null>(null)
  const [using, setUsing] = useState<string | null>(null)
  const [page, setPage] = useState(0)
  const [cursor, setCursor] = useState(lastPocket)
  const [bag, setBag] = useState<Record<string, { num: number; desc?: string }>>({})
  const [urls, setUrls] = useState<Record<string, string>>({})
  const all = [...balls, ...items]

  useEffect(() => {
    let alive = true
    void window.api.getBag().then((list) => {
      if (!alive) return
      const byKey = Object.fromEntries(list.map((e) => [e.id, { num: e.num, desc: e.desc }]))
      setBag(byKey)
      for (const r of all) {
        const num = r.num ?? byKey[r.key]?.num
        if (num !== undefined) void window.api.getItemIcon(num).then((u) => alive && u && setUrls((o) => ({ ...o, [r.key]: u })), () => undefined)
      }
    })
    return () => {
      alive = false
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const images = useImages(all.map((r) => urls[r.key]))
  const look = (r: Row): UnysBattleItem => ({ name: r.name, count: r.count, icon: images[all.indexOf(r)] })
  // un objet sans catégorie (poupée de fuite...) va avec les objets de combat
  const inPocket = (p: Pocket): Row[] =>
    p === 'balls'
      ? balls
      : items.filter((r) => {
          const c = bagCategories(r.num ?? bag[r.key]?.num ?? -1)
          return c.length ? c.includes(p) : p === 'battle'
        })
  const texts = kit.art.battle.texts // les mots de la ROM
  const names: Record<Pocket, string[]> = texts.pockets
  const rows = pocket ? inPocket(pocket) : []
  const pages = Math.max(1, Math.ceil(rows.length / UNYS_BATTLE_PAGE))
  const at = Math.min(page, pages - 1)
  const shown = rows.slice(at * UNYS_BATTLE_PAGE, (at + 1) * UNYS_BATTLE_PAGE)
  const chosen = rows.find((r) => r.key === using)
  const recent = all.find((r) => r.key === lastUsed)

  const scene =
    pocket && chosen
      ? unysBattleUse(kit, look(chosen), bag[chosen.key]?.desc ?? '', texts.use, cursor)
      : pocket
        ? unysBattleList(kit, names[pocket].join(' '), shown.map(look), at, pages, cursor)
        : unysBattlePockets(kit, POCKETS.map((p) => names[p]), recent ? { ...look(recent), label: texts.last } : null, cursor)
  const turn = (by: number): void => {
    if (pages < 2) return
    audio.se('select')
    setPage((at + by + pages) % pages)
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
      if (i === 8) back()
      else if (i === 6 || i === 7) turn(i === 6 ? -1 : 1)
      else if (shown[i]) {
        setUsing(shown[i].key)
        setCursor(0)
      }
    } else if (i === 5) onBack()
    else if (i === 4) {
      const p = recent && POCKETS.find((v) => inPocket(v).includes(recent))
      if (!recent || !p) return
      setPocket(p)
      setPage(Math.floor(inPocket(p).indexOf(recent) / UNYS_BATTLE_PAGE))
      setUsing(recent.key)
      setCursor(0)
    } else {
      lastPocket = i
      setPocket(POCKETS[i])
      setPage(0)
      setCursor(inPocket(POCKETS[i]).length ? 0 : 8)
    }
  }
  const labels = chosen
    ? [texts.use, texts.back]
    : pocket
      ? [0, 1, 2, 3, 4, 5].map((i) => shown[i]?.name ?? '').concat(tr('Page précédente', 'Previous page'), tr('Page suivante', 'Next page'), texts.back)
      : POCKETS.map((p) => names[p].join(' ')).concat(recent?.name ?? '', texts.back)
  return (
    <div className="contents" onWheel={(e) => pocket && !chosen && turn(e.deltaY > 0 ? 1 : -1)}>
      <Screen scene={scene} labels={labels} cursor={cursor} setCursor={setCursor} pick={pick} back={back} turn={pocket && !chosen ? turn : undefined} />
    </div>
  )
}

interface PartyProps {
  kit: UnysSkinKit
  party: (PartyMember & { index: number })[]
  use: { name: string; revive: boolean; pp?: 'one' | 'all' } | null
  sendOut: boolean
  trapped?: boolean
  onPick: (index: number, move?: number) => void
  onBack: (() => void) | null
}

const icons = new Map<string, Promise<string | null>>()
function iconOf(key: string): Promise<string | null> {
  let p = icons.get(key)
  if (!p) {
    const [dex, form] = key.split('-').map(Number)
    icons.set(key, (p = window.api.getMonIcon(dex, form).catch(() => null)))
  }
  return p
}
const iconKey = (m: PartyMember): string => `${m.dexNum ?? 0}-${m.look?.form ?? 0}`

export function UnysBattleParty({ kit, party, use, sendOut, trapped, onPick, onBack }: PartyProps) {
  const mons = party.slice(0, 6)
  const [view, setView] = useState<'list' | 'select' | 'moves'>('list')
  const [chosen, setChosen] = useState(0)
  const [cursor, setCursor] = useState(0)
  const [notice, setNotice] = useState<string | null>(null)
  const [sheet, setSheet] = useState<number | null>(null) // fiche ouverte : sa page de départ
  const [urls, setUrls] = useState<Record<string, string>>({})
  const keys = mons.map(iconKey).join()
  useEffect(() => {
    let alive = true
    for (const key of new Set(keys.split(','))) if (!key.startsWith('0-')) void iconOf(key).then((u) => alive && u && setUrls((o) => ({ ...o, [key]: u })))
    return () => {
      alive = false
    }
  }, [keys])
  const sheets = useImages(mons.map((m) => urls[iconKey(m)]))
  const first = (s: Img | null): Img | undefined => (s ? cut(s, 0, 0, 32, 32) : undefined)
  const list: UnysBattleMon[] = mons.map((m, i) => ({ name: m.name, level: m.level, hp: m.hp, maxHp: m.maxHp, gender: m.gender, status: m.status ? ((m.status === 'tox' ? 'psn' : m.status) as DsStatus) : undefined, fainted: m.fainted, active: m.active, icon: first(sheets[i]) }))
  const moves = mons[chosen]?.moves ?? []
  const texts = kit.art.battle.texts
  const none = texts.noEffect
  const about = (line: string, name: string): string => line.replace('{0}', name)
  const toList = (): void => {
    setView('list')
    setCursor(chosen)
  }
  const pickMon = (i: number): void => {
    const m = mons[i]
    if (!m) return
    setChosen(i)
    if (use?.pp) {
      if (!(m.moves ?? []).some((v) => v.pp < v.maxPp)) setNotice(none)
      else if (use.pp === 'all') onPick(m.index)
      else (setView('moves'), setCursor(0))
    } else if (use) {
      if (use.revive ? m.fainted : !m.fainted) onPick(m.index)
      else setNotice(none)
    } else (setView('select'), setCursor(0))
  }
  const send = (): void => {
    const m = mons[chosen]
    if (!m) return
    if (m.fainted) setNotice(about(texts.fainted, m.name))
    else if (m.active) setNotice(about(texts.active, m.name))
    else if (trapped && !sendOut) setNotice(about(texts.cannot, mons.find((v) => v.active)?.name ?? ''))
    else onPick(m.index)
  }
  const pick = (i: number): void => {
    audio.se('select')
    if (notice) return setNotice(null)
    if (view === 'list') {
      if (i === 6) onBack?.()
      else pickMon(i)
    } else if (view === 'select') {
      if (i === 0) send()
      else if (i < 3) setSheet(i === 1 ? 0 : 3)
      else toList()
    } else if (i === 4) toList()
    else if (moves[i]) {
      if (moves[i].pp >= moves[i].maxPp) setNotice(none)
      else onPick(mons[chosen].index, i)
    }
  }
  const mon = list[chosen] ?? list[0]
  const message = notice ?? (use ? texts.useOn : texts.choose)
  const scene =
    view === 'select' && mon && !notice
      ? unysBattleSelect(kit, mon, texts.shift, cursor)
      : view === 'moves' && mon && !notice
        ? unysBattlePp(kit, mon, moves, texts.which, cursor)
        : unysBattleParty(kit, list, message, Boolean(onBack), cursor)
  const labels =
    view === 'select' ? [texts.shift, texts.summary, texts.moves, texts.back] : view === 'moves' ? [0, 1, 2, 3].map((i) => moves[i]?.name ?? '').concat(texts.back) : [0, 1, 2, 3, 4, 5].map((i) => mons[i]?.name ?? '').concat(texts.back)
  if (sheet !== null && mons[chosen]) return <UnysBattleSummary kit={kit} member={mons[chosen]} start={sheet} onClose={() => setSheet(null)} />
  return <Screen scene={scene} labels={labels} cursor={cursor} setCursor={setCursor} pick={pick} back={() => (notice ? setNotice(null) : view === 'list' ? onBack?.() : toList())} />
}

/** Cinquième attaque pendant le combat : l'écran d'apprentissage de Blanc 2 ; -1 = ne pas apprendre. */
export function UnysBattleLearn({ kit, mon, moves, onForget }: { kit: UnysSkinKit; mon: string; moves: MoveLearnMove[]; onForget: (slot: number) => void }) {
  const [cursor, setCursor] = useState(0)
  const known = moves.slice(0, 4)
  const asking = moves[4]
  const opened = useRef(performance.now()) // pas de réponse en faisant défiler le texte
  const options = [...known.map((m, i) => ({ label: m.name, run: () => onForget(i) })), { label: tr(`Ne pas apprendre ${asking.name}`, `Don't learn ${asking.name}`), run: () => onForget(-1) }]
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      e.preventDefault()
      e.stopImmediatePropagation()
      const d = menuDirection(e.keyCode)
      if (e.repeat || performance.now() - opened.current < 400) return
      if (isBackKey(e)) onForget(-1)
      else if (isConfirmKey(e.keyCode)) options[cursor].run()
      else if (d === 'up' || d === 'down') setCursor((c) => (c + (d === 'up' ? options.length - 1 : 1)) % options.length)
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  })
  const title = tr(`${mon} veut apprendre ${asking.name}. Quelle attaque oublier ?`, `${mon} wants to learn ${asking.name}. Which move should it forget?`)
  return <UnysLearn kit={kit} title={title} asking={asking} known={known} options={options} cursor={cursor} onClose={() => onForget(-1)} />
}
