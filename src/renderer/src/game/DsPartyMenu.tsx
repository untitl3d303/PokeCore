import { useEffect, useMemo, useState } from 'react'
import type { BattleUi } from '@shared/battleUi'
import type { PartyMember } from '@shared/battle'
import type { MenuScreens } from '@shared/menuScreens'
import { cut, type Img } from '@shared/dsImg'
import { moveOn, partyList, partyMoves, partySelect, withMessage, type DsMenuSkin, type DsMon, type DsScene } from '@shared/dsMenus'
import { tr } from '@shared/lang/tr'
import { moveScene, movesScene, summaryScene } from '@shared/dsSheet'
import { audio } from '../audio'
import { dsMonIconUrl } from './dsMonIconUrl'
import DsMoveEffects from './DsMoveEffects'
import DsScreen, { useDsKeys, useImages } from './DsScreen'
import { useDsSkin } from './dsSkin'

// Écran Équipe de Platine pendant un combat (mêmes propriétés que RomPartyMenu : `ui` et `menus` ne servent pas ici).
interface Props {
  ui: BattleUi
  menus: MenuScreens
  party: (PartyMember & { index: number })[]
  doubles: boolean
  use: { name: string; revive: boolean; pp?: 'one' | 'all' } | null
  sendOut: boolean
  trapped?: boolean // piégé : la console le dit au moment d'envoyer
  onPick: (index: number, move?: number) => void
  onBack: (() => void) | null
}

type View = 'list' | 'select' | 'moves' | 'summary' | 'check' | 'move'

// Icônes de la créature (2 images de 32x32 l'une sous l'autre) : celles de Platine si le canal existe.
const icons = new Map<string, Promise<string | null>>()
const iconKey = (m?: { dexNum?: number; look?: { form?: number } }): string => `${m?.dexNum ?? 0}-${m?.look?.form ?? 0}`
function iconOf(key: string): Promise<string | null> {
  let p = icons.get(key)
  if (!p) {
    const [dex, form] = key.split('-').map(Number)
    p = dsMonIconUrl(dex, form).catch(() => null)
    icons.set(key, p)
  }
  return p
}

export default function DsPartyMenu(props: Props) {
  const skin = useDsSkin() as DsMenuSkin | null | undefined
  return skin?.menus ? <Party {...props} skin={skin} /> : null
}

function Party({ skin, party, use, sendOut, trapped, onPick, onBack }: Props & { skin: DsMenuSkin }) {
  const mons = party.slice(0, 6)
  const [view, setView] = useState<View>('list')
  const [chosen, setChosen] = useState(0)
  const [cursor, setCursor] = useState(0)
  const [slot, setSlot] = useState(0)
  const [notice, setNotice] = useState<string | null>(null)
  const [urls, setUrls] = useState<Record<string, string>>({})
  const [pose, setPose] = useState(0)

  const dexKey = mons.map(iconKey).join()
  useEffect(() => {
    let alive = true
    for (const key of new Set(dexKey.split(',')))
      if (!key.startsWith('0-')) void iconOf(key).then((u) => alive && u && setUrls((o) => ({ ...o, [key]: u })))
    const t = setInterval(() => setPose((p) => p ^ 1), 133)
    return () => {
      alive = false
      clearInterval(t)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dexKey])
  const sheets = useImages(mons.map((m) => urls[iconKey(m)]))
  const frames = useMemo(() => sheets.map((s) => (s ? [cut(s, 0, 0, 32, 32), cut(s, 0, s.height >= 64 ? 32 : 0, 32, 32)] : null)), [...sheets])
  const list: DsMon[] = mons.map((m, i) => ({ ...m, icon: frames[i]?.[m.fainted ? 0 : pose] as Img | undefined }))

  const none = tr('Ça n’aura aucun effet.', "It won't have any effect.")
  const open = (v: View, at = 0): void => {
    setView(v)
    setCursor(at)
  }
  const toList = (): void => open('list', chosen)
  const pickMon = (i: number): void => {
    const m = mons[i]
    if (!m) return
    setChosen(i)
    setCursor(i)
    if (use?.pp) {
      if (!(m.moves ?? []).some((v) => v.pp < v.maxPp)) setNotice(none)
      else if (use.pp === 'all') onPick(m.index)
      else open('moves')
    } else if (use) {
      if (use.revive ? m.fainted : !m.fainted) onPick(m.index)
      else setNotice(none)
    } else open('select')
  }
  const send = (): void => {
    const m = mons[chosen]
    if (!m) return
    if (m.fainted) setNotice(tr(`${m.name} n’a plus d’énergie\npour combattre!`, `${m.name} has no energy\nleft to battle!`))
    else if (m.active) setNotice(tr(`${m.name} est déjà au\ncombat!`, `${m.name} is already\nin battle!`))
    else if (trapped && !sendOut) setNotice(tr(`${mons.find((v) => v.active)?.name ?? m.name} ne peut pas être\néchangé!`, `${mons.find((v) => v.active)?.name ?? m.name} can’t be switched\nout!`))
    else onPick(m.index)
  }
  const sheet = mons[chosen]?.sheet
  // fiche suivante ou précédente de l'équipe, même écran
  const turn = (step: number): void => setChosen((c) => (c + step + mons.length) % mons.length)
  const detail = (i: number): void => {
    if (!sheet?.moves[i]) return
    setSlot(i)
    open('move', i)
  }
  const moves = mons[chosen]?.moves ?? []
  const pickMove = (i: number): void => {
    const v = moves[i]
    if (!v) return
    if (v.pp >= v.maxPp) setNotice(none)
    else onPick(mons[chosen].index, i)
  }
  const pick = (i: number): void => {
    audio.se('select')
    if (view === 'list') {
      if (i === 6) onBack?.()
      else pickMon(i)
    } else if (view === 'select') {
      if (i === 0) send()
      else if (i === 2) open('summary', 2)
      else if (i === 3) open('check')
      else toList()
    } else if (view === 'summary') {
      if (i === 3) open('select')
      else if (i === 2) open('check')
      else turn(i === 0 ? 1 : -1)
    } else if (view === 'check') {
      if (i === 7) open('select')
      else if (i === 6) open('summary', 2)
      else if (i >= 4) turn(i === 4 ? 1 : -1)
      else detail(i)
    } else if (view === 'move') {
      if (i === 4) open('check', slot)
      else detail(i)
    } else if (i === 4) toList()
    else pickMove(i)
  }

  const shown = list[chosen] ?? list[0]
  const base: DsScene =
    view === 'select' && shown
      ? partySelect(skin, shown, sendOut ? tr('ENVOYER', 'SEND OUT') : tr('ECHANGER', 'SHIFT'), cursor)
      : view === 'summary' && shown && sheet
        ? summaryScene(skin, shown, sheet, cursor)
        : view === 'check' && shown && sheet
          ? movesScene(skin, shown, sheet, cursor)
          : view === 'move' && shown && sheet
            ? moveScene(skin, shown, sheet, slot, cursor)
            : view === 'moves' && shown
        ? partyMoves(skin, shown, moves, tr('Laquelle restaurer?', 'Restore which move?'), cursor)
        : partyList(skin, list, cursor, use ? tr('Utiliser sur quel {#Mon}?', 'Use on which {#Mon}?') : tr('Choisir un {#Mon}.', 'Choose a {#Mon}.'), Boolean(onBack))
  const scene = notice ? withMessage(skin, base, notice) : base

  useDsKeys({
    dir: (d) => {
      if (notice) return
      const next = moveOn(base.boxes, cursor, d)
      if (next !== cursor) audio.se('select')
      setCursor(next)
    },
    confirm: () => (notice ? setNotice(null) : pick(cursor)),
    back: () =>
      notice ? setNotice(null) : view === 'list' ? onBack?.() : view === 'summary' || view === 'check' ? open('select') : view === 'move' ? open('check', slot) : toList(),
    digit: (n) => !notice && view === 'list' && n <= mons.length && pickMon(n - 1)
  })

  const word = (i: number): string => skin.menus.sheet?.words[i] ?? ''
  const sheetNames = [0, 1, 2, 3].map((i) => skin.menus.sheet?.moveNames[sheet?.moves[i]?.num ?? -1] ?? '')
  const labels =
    view === 'list'
      ? [0, 1, 2, 3, 4, 5].map((i) => mons[i]?.name ?? '').concat(tr('Retour', 'Back'))
      : view === 'select'
        ? [sendOut ? tr('ENVOYER', 'SEND OUT') : tr('ECHANGER', 'SHIFT'), tr('Retour', 'Back'), word(18), word(19)]
        : view === 'summary'
          ? [tr('Suivant', 'Next'), tr('Précédent', 'Previous'), word(19), tr('Retour', 'Back')]
          : view === 'check'
            ? [...sheetNames, tr('Suivant', 'Next'), tr('Précédent', 'Previous'), word(18), tr('Retour', 'Back')]
            : view === 'move'
              ? [...sheetNames, tr('Retour', 'Back')]
        : [0, 1, 2, 3].map((i) => moves[i]?.name ?? '').concat(tr('Retour', 'Back'))
  return (
    <>
      <DsScreen scene={scene} labels={notice ? [tr('Suite', 'Next')] : labels} onHover={setCursor} onPick={pick} onAny={notice ? () => setNotice(null) : undefined} />
      {view === 'move' && <DsMoveEffects move={sheet?.moves[slot]?.num} />}
    </>
  )
}
