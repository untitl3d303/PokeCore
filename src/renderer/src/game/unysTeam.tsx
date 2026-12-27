// Équipe et fiche de Blanc 2 : mêmes fonctions que TeamScreen (qui garde les données, l'évolution et l'apprentissage),
// écrans dessinés avec les images de la ROM.
import { useEffect, useState } from 'react'
import { TYPE_COLOR, TYPE_FR as BATTLE_TYPE_FR } from '@shared/battle'
import { STAT_IDS } from '@shared/mon'
import { STAT_LABELS, type TeamMonView } from '@shared/team'
import { tr } from '@shared/lang/tr'
import { monCardFrom } from '@shared/coop/chat'
import type { Img } from '@shared/dsImg'
import type { MonAnims } from '@shared/monAnim'
import { CATEGORY_FR } from '@shared/team'
import { unysList, unysPartyScene, type UnysMon } from '@shared/unysMenus'
import { UNYS_SHEET_BUTTONS, UNYS_SHEET_PAGES, UNYS_SHEET_SPRITE, UNYS_SHEET_TABS, unysSheetScene, type UnysSheetMon } from '@shared/unysSheet'
import { MonFrontOnce } from './gbaMonAnimCanvas'
import { MON_DRAG_TYPE } from './chat/monDrag'
import { isBackKey } from './controls'
import { isConfirmKey, menuDirection } from './menuNav'
import { useImages } from './DsScreen'
import UnysView from './unysView'
import type { UnysSkinKit } from './unysKit'

interface Item { id: string; num: number; name: string; count: number; usable: boolean; pocket: number }

export interface UnysTeamProps {
  kit: UnysSkinKit
  team: TeamMonView[] | null
  sel: number
  setSel: (i: number) => void
  busy: boolean // évolution ou attaque à apprendre par-dessus : elles gèrent les touches
  actions: { action: string; label: string }[]
  run: (action: string) => void
  panel: 'use' | 'give' | null
  closePanel: () => void
  bag: Item[]
  forget: { key: string; moves: string[]; verb: string } | null
  useItem: (key: string, forget?: number) => void
  giveItem: (key: string) => void
  msg: string
  swapFrom: number | null
  swap: (a: number, b: number) => void
  endSwap: () => void
  swapMoves: (a: number, b: number) => void
  fieldMoves: (mon: TeamMonView) => { id: string; name: string }[]
  onFieldMove?: (id: string) => void
  picking: boolean
  choose: (i: number) => void
  onClose: () => void
  sprite: string | null // grand dessin du monstre choisi, animé sur la fiche
  anim: MonAnims | undefined
}

const icons = new Map<string, Promise<string | null>>()
const iconOf = (m: TeamMonView): Promise<string | null> => {
  const key = `${m.egg ? 0 : m.dex}-${m.form ?? 0}`
  let p = icons.get(key)
  if (!p) icons.set(key, (p = window.api.getMonIcon(m.egg ? 0 : m.dex, m.form ?? 0).catch(() => null)))
  return p
}
const english = (type: string): string => (TYPE_COLOR[type] ? type : (Object.entries(BATTLE_TYPE_FR).find(([, fr]) => fr === type)?.[0] ?? type))

export default function UnysTeam(p: UnysTeamProps) {
  const { kit, team, sel } = p
  const mons = team ?? []
  const mon = mons[sel]
  const [menu, setMenu] = useState<number | null>(null)
  const [sheet, setSheet] = useState<number | null>(null)
  const [move, setMove] = useState(0)
  const [held, setHeld] = useState<number | null>(null) // attaque choisie, à échanger
  const [row, setRow] = useState(0) // ligne de la liste d'objets
  const [iconUrls, setIconUrls] = useState<Record<string, string>>({})

  useEffect(() => {
    let alive = true
    for (const m of mons) void iconOf(m).then((u) => alive && u && setIconUrls((o) => ({ ...o, [m.uid]: u })))
    return () => {
      alive = false
    }
  }, [team]) // eslint-disable-line react-hooks/exhaustive-deps
  const sheets = useImages(mons.map((m) => iconUrls[m.uid]))
  const first = (img: Img | null): Img | undefined => (img ? { width: 32, height: 32, rgba: img.rgba.subarray(0, 32 * 32 * 4) } : undefined)
  const list: UnysMon[] = mons.map((m, i) => ({
    name: (m.shiny && !m.egg ? '★' : '') + m.name,
    level: m.level,
    hp: m.hp,
    max: m.stats.hp,
    gender: m.gender,
    egg: m.egg,
    status: m.status === 'tox' ? 'psn' : m.status,
    icon: first(sheets[i]),
    held: !m.egg && Boolean(m.heldItem)
  }))

  const field = mon && !mon.egg && p.onFieldMove ? p.fieldMoves(mon) : []
  const actions = [
    ...(mon && !mon.egg ? [{ action: 'sheet', label: tr('Résumé', 'Summary') }] : []),
    ...field.map((f) => ({ action: `field:${f.id}`, label: f.name })),
    ...(p.picking ? [] : p.actions),
    { action: 'cancel', label: tr('Retour', 'Back') }
  ]
  const panelRows = p.forget
    ? p.forget.moves.map((m, i) => ({ label: `${p.forget!.verb} ${m}`, run: () => p.useItem(p.forget!.key, i) }))
    : p.bag
        .filter((b) => (p.panel === 'use' ? b.usable : b.pocket !== 2))
        .map((b) => ({ label: `${b.name} ×${b.count}`, run: () => (p.panel === 'use' ? p.useItem(b.id) : p.giveItem(b.id)) }))
  const rows = p.panel ? [...panelRows, { label: tr('Retour', 'Back'), run: p.closePanel }] : []
  const at = Math.min(row, Math.max(0, rows.length - 1))
  useEffect(() => setRow(0), [p.panel, p.forget])

  const run = (action: string): void => {
    setMenu(null)
    if (action === 'sheet') (setSheet(0), setMove(0), setHeld(null))
    else if (action.startsWith('field:')) p.onFieldMove?.(action.slice(6))
    else if (action !== 'cancel') p.run(action)
  }
  const step = (from: number, d: number): number => Math.min(mons.length - 1, Math.max(0, from + d))
  const pickMon = (i: number): void => {
    if (p.swapFrom !== null) (p.swap(p.swapFrom, i), p.endSwap())
    else if (p.picking) p.choose(i)
    else (p.setSel(i), setMenu(0))
  }
  const pickMove = (i: number): void => {
    if (held === null) (setHeld(i), setMove(i))
    else {
      if (held !== i) p.swapMoves(held, i)
      setHeld(null)
      setMove(i)
    }
  }

  useEffect(() => {
    if (p.busy) return
    const onKey = (e: KeyboardEvent): void => {
      const dir = menuDirection(e.keyCode)
      const ok = isConfirmKey(e.keyCode)
      const back = isBackKey(e)
      if (!dir && !ok && !back) return
      e.preventDefault()
      e.stopImmediatePropagation()
      const d = dir === 'up' || dir === 'left' ? -1 : 1
      if (p.panel) {
        if (back) p.closePanel()
        else if (ok) rows[at]?.run()
        else setRow((at + d + rows.length) % rows.length)
      } else if (sheet !== null) {
        if (back) (held !== null ? setHeld(null) : setSheet(null))
        else if (dir === 'left' || dir === 'right') (setSheet((sheet + d + UNYS_SHEET_PAGES) % UNYS_SHEET_PAGES), setHeld(null))
        else if (sheet === 3 && mon) {
          if (ok) pickMove(move)
          else setMove((move + d + mon.moves.length) % mon.moves.length)
        } else if (dir) (p.setSel(step(sel, d)), setHeld(null))
      } else if (menu !== null) {
        if (back) setMenu(null)
        else if (ok) run(actions[menu].action)
        else setMenu((menu + d + actions.length) % actions.length)
      } else if (back) p.swapFrom !== null ? p.endSwap() : p.onClose()
      else if (ok) mon && pickMon(sel)
      else p.setSel(step(sel, dir === 'up' ? -2 : dir === 'down' ? 2 : d))
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  })

  if (sheet !== null && mon && !p.panel) {
    const scene = unysSheetScene(kit, sheetMon(kit, mon, list[sel]), sheet, sheetLabels(), move, held)
    const turn = (page: number): void => (setSheet(page), setHeld(null))
    const button = (x: number, w: number) => ({ x, y: 168, w, h: 24 })
    // zones : 4 attaques, 2 onglets, monstre précédent et suivant, fermer, retour
    const clicks: (() => void)[] = [
      ...[0, 1, 2, 3].map((i) => () => pickMove(i)),
      () => turn(0),
      () => turn(sheet === 0 ? 1 : (sheet % (UNYS_SHEET_PAGES - 1)) + 1),
      () => (p.setSel(step(sel, -1)), setHeld(null)),
      () => (p.setSel(step(sel, 1)), setHeld(null)),
      p.onClose,
      () => setSheet(null)
    ]
    const b = UNYS_SHEET_BUTTONS
    const boxes = [
      ...scene.boxes,
      button(UNYS_SHEET_TABS[0], 40),
      button(UNYS_SHEET_TABS[1], 40),
      button(b.up, 24),
      button(b.down, 24),
      button(b.close, 24),
      button(b.back, 24)
    ]
    return (
      <UnysView
        scene={{ img: scene.img, boxes }}
        labels={['1', '2', '3', '4', tr('Renseignements', 'Info'), tr('Capacités', 'Skills'), tr('Précédent', 'Previous'), tr('Suivant', 'Next'), tr('Fermer', 'Close'), tr('Retour', 'Back')]}
        onPick={(i) => clicks[i]?.()}
        onClose={() => setSheet(null)}
        overlay={p.sprite && !mon.egg ? { ...UNYS_SHEET_SPRITE, node: <MonFrontOnce key={mon.uid} anim={p.anim} src={p.sprite} alt={mon.species} className="h-full w-full" /> } : undefined}
      />
    )
  }

  const message = p.msg || (p.swapFrom !== null ? tr('Échanger avec qui ?', 'Swap with which one?') : tr('Choisir un {#Mon}.', 'Choose a {#Mon}.'))
  let scene = unysPartyScene(kit, list, sel, p.swapFrom, message)
  const back = { x: 208, y: 172, w: 48, h: 20 }
  if (p.panel) scene = unysList(kit, kit.frame, kit.cursor, scene, rows.map((r) => r.label), at)
  else if (menu !== null) scene = unysList(kit, kit.frame, kit.cursor, scene, actions.map((a) => a.label), menu)
  else scene = { img: scene.img, boxes: [...scene.boxes, back] }
  return (
    <UnysView
      scene={scene}
      labels={p.panel ? rows.map((r) => r.label) : menu !== null ? actions.map((a) => a.label) : [...mons.map((m) => m.name), '', '', '', '', '', ''].slice(0, 6).concat(tr('Retour', 'Back'))}
      onPick={(i) => (p.panel ? rows[i]?.run() : menu !== null ? run(actions[i].action) : i === 6 ? p.onClose() : pickMon(i))}
      onContext={(i) => !p.panel && menu === null && i < mons.length && !p.picking && (p.setSel(i), setMenu(0))}
      onClose={() => (p.panel ? p.closePanel() : menu !== null ? setMenu(null) : p.onClose())}
      drag={p.panel || menu !== null || p.picking ? undefined : (i) => (mons[i] ? { type: MON_DRAG_TYPE, data: JSON.stringify(monCardFrom(mons[i])) } : null)}
    />
  )
}

const CATEGORIES = [CATEGORY_FR.physical, CATEGORY_FR.special, CATEGORY_FR.status]

/** La fiche, à partir de la vue commune et des numéros du jeu. */
export function sheetMon(kit: UnysSkinKit, mon: TeamMonView, base: UnysMon): UnysSheetMon {
  const { art } = kit
  const x = mon.unys
  const ability = x ? art.abilities[x.ability] : undefined
  return {
    ...base,
    name: mon.name,
    status: base.status,
    dex: mon.dex,
    species: mon.species,
    types: mon.types.map(english),
    nature: mon.nature,
    ability: ability?.name || mon.ability,
    abilityDesc: ability?.desc ?? '',
    trainer: mon.originTrainer,
    id: x?.id ?? '-----',
    exp: x?.exp ?? 0,
    toNext: x?.toNext ?? 0,
    part: x?.part ?? 0,
    ball: x?.ball ?? 4,
    shiny: mon.shiny,
    itemName: mon.heldItem ?? '',
    memo: [
      tr(`Nature ${mon.nature}.`, `${mon.nature} nature.`),
      tr(`Capturé avec : ${mon.ball}.`, `Caught with: ${mon.ball}.`),
      mon.metLocation ?? '',
      mon.hmOnly ? tr('Exception CS (ne combat pas)', 'HM exception (does not battle)') : '',
      mon.link ?? ''
    ].filter(Boolean),
    stats: STAT_IDS.map((id) => [STAT_LABELS[id], id === 'hp' ? `${mon.hp}/${mon.stats.hp}` : String(mon.stats[id]), mon.natureUp === id ? '+' : mon.natureDown === id ? '-' : '']),
    ivs: STAT_IDS.map((id) => [STAT_LABELS[id], `${mon.ivs[id]} / ${mon.evs[id]}`]),
    hidden: `${mon.hiddenPower.type} ${mon.hiddenPower.power}`,
    moves: mon.moves.map((m) => ({ name: m.name, pp: m.pp, maxPp: m.maxPp, type: english(m.type), category: Math.max(0, CATEGORIES.indexOf(m.category)), power: m.power, accuracy: m.accuracy, desc: art.moveDescs[m.num ?? 0] ?? '' }))
  }
}

export const sheetLabels = () => ({
  dex: tr('N° {#Dex}', '{#Dex} No.'),
  name: tr('Nom', 'Name'),
  type: tr('Type', 'Type'),
  trainer: tr('D.O.', 'OT'),
  id: tr('N° ID', 'ID No.'),
  exp: tr('Points Exp.', 'Exp. Points'),
  next: tr('Niveau suivant', 'To next level'),
  item: tr('Objet', 'Item'),
  none: tr('Aucun', 'None'),
  ability: tr('Talent', 'Ability'),
  category: tr('Catégorie', 'Category'),
  power: tr('Puissance', 'Power'),
  accuracy: tr('Précision', 'Accuracy'),
  hp: tr('PV', 'HP'),
  hidden: tr('P. Cachée', 'Hidden P.')
})
