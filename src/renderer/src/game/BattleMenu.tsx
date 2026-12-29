import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { MonLook } from '@shared/monLook'
import { onRomRegionChange } from './neighbors'
import { tr } from '@shared/lang/tr'
import { isBackKey } from './controls'
import { TYPE_COLOR, type BattleAction, type BattleView, type SafariAct } from '@shared/battle'
import { useSyncExternalStore } from 'react'
import { getDisplay, subscribeDisplay } from '../settings/displayStore'
import { menuBalls } from '@shared/balls'
import { UI_MSG } from '@shared/lang/uiMsg'
import { getLang, subscribeLang } from '../settings/langStore'
import { audio } from '../audio'
import { isConfirmKey, menuDirection, moveCursor, yesNoCursor } from './menuNav'
import { DS_BACK, dsBandBoxes, nextBox, sideNav, unysBandMove } from '@shared/bandNav'
import { UNYS_ON_BACK } from '@shared/unysBattleDraw'
import { createPortal } from 'react-dom'
import type { BattleUi } from '@shared/battleUi'
import GbaTextbox from './GbaTextbox'
import DsBattleBand, { dsType } from './DsBattleBand'
import { useDsSkin } from './dsSkin'
import { useUnysKit } from './unysKit'
import { useBandSkins, useBandUi, useFrameRegion } from './framePack'
import { UnysBandView } from './unysBattleView'
import MegaToggle from './MegaToggle'
import { UnysBattleBag, UnysBattleLearn, UnysBattleParty } from './unysBattleMenus'
import { DS_TYPES } from '@shared/dsUi'
import type { DsChip } from '@shared/dsDock'
import ModernTextbox from './ModernTextbox'
import ChoiceBox from './ChoiceBox'
import { gbaUpper } from './gameText'
import type { MenuScreens } from '@shared/menuScreens'
import RomPartyMenu from './RomPartyMenu'
import RomBagMenu from './RomBagMenu'
import DsPartyMenu from './DsPartyMenu'
import DsLearnMenu from './DsLearnMenu'
import type { DsMenuSkin } from '@shared/dsMenus'
import DsBagMenu from './DsBagMenu'
import { BAG_CATEGORIES, BAG_PAGE, bagCategories, bagPages, moveBagCursor, type BagCategory } from '@shared/battleBag'

// Petit sprite de face d'un monstre de l'équipe (cadres modernes), image de la ROM mise en cache.
const iconCache = new Map<string, string | null>()
onRomRegionChange(() => iconCache.clear())
function PartyIcon({ dex, shiny, female, look }: { dex: number; shiny: boolean; female: boolean; look?: MonLook }): React.JSX.Element {
  const key = `${dex}-${shiny ? 1 : 0}-${female ? 1 : 0}-${look?.form ?? 0}-${look?.seed ?? ''}`
  const [src, setSrc] = useState<string | null>(iconCache.get(key) ?? null)
  useEffect(() => {
    if (iconCache.has(key)) {
      setSrc(iconCache.get(key) ?? null)
      return
    }
    let alive = true
    void window.api.getBattleSprites(dex, shiny, { ...look, female }).then((s) => {
      iconCache.set(key, s.front)
      if (alive) setSrc(s.front)
    })
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  return <span className="inline-block h-10 w-10 shrink-0">{src && <img src={src} alt="" className="h-10 w-10 object-contain" style={{ imageRendering: 'pixelated' }} />}</span>
}

interface Props {
  view: BattleView
  onAct: (action: BattleAction) => void
  // mode cadre GBA : le menu principal et les attaques se dessinent dans la boîte de texte de la ROM
  gbaSlot?: HTMLElement | null
  ui?: BattleUi | null
  // écrans Équipe et Sac de la ROM, dessinés sur tout l'écran de combat (screenSlot)
  menus?: MenuScreens | null
  screenSlot?: HTMLElement | null
  // combat 3D plein écran : menu en colonne et transparent (gbaSlot = zone en bas à droite)
  plein?: boolean
}

type Screen = 'main' | 'moves' | 'party' | 'bag' | 'bagItems' | 'target' | 'ppMove' | 'blocks'

// Cases au style de l'écran Équipe : carte arrondie, bordure de 2 px, fond teinté par le type s'il y en a un.
const card = 'rounded-xl border-2 px-3 py-2 text-left text-sm font-semibold text-slate-100 disabled:opacity-40'
function cardTint(color: string | undefined, on: boolean): { className: string; style?: React.CSSProperties } {
  if (color) return { className: card, style: { borderColor: on ? color : `${color}66`, backgroundColor: `${color}${on ? '40' : '1a'}` } }
  return { className: `${card} ${on ? 'border-[var(--accent)] bg-slate-700' : 'border-slate-700 bg-slate-800 hover:bg-slate-700'}` }
}

// Couleurs des 4 cases du menu principal : Combat / Sac / monstre / Fuite.
const MAIN_COLORS = ['#ef4444', '#f59e0b', '#22c55e', '#3b82f6']

// Habillage DS : couleur de chaque bouton (au Parc Safari, la plus proche de sa fonction) et libellés du menu principal.
const DS_CHIP: Record<string, DsChip> = { moves: 'fight', bag: 'bag', party: 'team', run: 'run', ball: 'fight', bait: 'bag', block: 'bag', rock: 'team', near: 'team' }
const dsMainLabel = (key: string): string =>
  key === 'moves' ? tr('ATTAQUE', 'FIGHT') : key === 'bag' ? tr('SAC', 'BAG') : key === 'party' ? tr('ÉQUIPE', 'TEAM') : tr('FUITE', 'RUN')

// Catégories du Sac (cadres modernes) : libellé, couleur et icône d'un objet de la ROM.
const BAG_LOOK: Record<BagCategory, { fr: string; en: string; color: string; icon: number }> = {
  hp: { fr: 'Soins PV / PP', en: 'HP / PP restore', color: '#2ec86e', icon: 22 },
  balls: { fr: 'Balls', en: 'Balls', color: '#eb5046', icon: 4 },
  status: { fr: 'Soins statut', en: 'Status healers', color: '#f0b432', icon: 18 },
  battle: { fr: 'Objets combat', en: 'Battle items', color: '#aa64f0', icon: 75 }
}

// Une case du menu : ce qu'elle affiche, si elle est utilisable, et ce qu'elle fait.
interface Entry {
  key: string
  label: ReactNode
  sub?: ReactNode
  color?: string // couleur du type (cases d'attaques)
  disabled?: boolean
  text?: string // libellé sans numéro (cases du Sac moderne)
  icon?: number
  note?: string
  center?: boolean
  short?: string // libellé dans la boîte de texte du jeu (menu du Parc Safari)
  run: () => void
}

// Menu du combat : COMBAT / SAC / monstre / FUITE, puis le choix de l'attaque ou du monstre.
// Au clavier : flèches, WASD ou ZQSD pour se déplacer, Entrée / Espace pour valider, Échap pour revenir,
// et les chiffres 1 à 6 restent des raccourcis.
export default function BattleMenu({ view, onAct, gbaSlot, ui, menus, screenSlot, plein }: Props) {
  const [screen, setScreen] = useState<Screen>('main')
  const [cursor, setCursor] = useState(0)
  const [turned, setTurned] = useState<0 | 1 | 2>(0) // Blanc 2 rotatif : monstre en retrait dont on regarde les attaques
  const [using, setUsing] = useState<{ key: string; name: string; revive: boolean; pp?: 'one' | 'all' } | null>(null) // objet à donner : choix du monstre
  const [ppTarget, setPpTarget] = useState(0) // Huile : monstre choisi (index dans view.party), reste à choisir l'attaque
  const [category, setCategory] = useState<BagCategory>('hp') // Sac moderne
  const [page, setPage] = useState(0)
  const [ballNums, setBallNums] = useState<Record<string, number>>({}) // Ball -> numéro d'objet (icônes)
  const showEffect = useSyncExternalStore(subscribeDisplay, () => getDisplay().showEffect)
  const t = UI_MSG[useSyncExternalStore(subscribeLang, getLang)] // langue des libellés (réglage Texte)
  const glass = useSyncExternalStore(subscribeDisplay, () => getDisplay().modernHud)
  const ask = view.askSwitch
  const screenDs = useDsSkin()
  const screenUnys = useUnysKit() // combat de Blanc 2 : Sac et Équipe de sa ROM
  const { ds, unys } = useBandSkins(screenDs, screenUnys) // bande du bas : le pack de cadres choisi
  const bandUi = useBandUi(ui ?? null)
  const frameRegion = useFrameRegion()
  const hudBag = glass && Boolean(gbaSlot) // Sac moderne en 4 catégories, dans la bande du bas
  useEffect(() => {
    if (!hudBag) return
    let alive = true
    void window.api.getBag().then((all) => alive && setBallNums(Object.fromEntries(all.map((e) => [e.id, e.num])))).catch(() => undefined)
    return () => {
      alive = false
    }
  }, [hudBag])
  const current: Screen = view.mustSwitch || ask?.picking ? 'party' : screen
  // Balles disponibles (stock > 0) ; la capture n'est possible que contre un monstre sauvage.
  const balls = menuBalls(view)
  const ballName = (id: string): string => view.extraBalls?.find((b) => b.id === id)?.name ?? t.balls[id]
  const learn = view.learnPrompt
  const who = view.safari?.player ?? view.player?.name ?? '' // au Parc Safari, c'est le joueur qui agit

  const [mega, setMega] = useState(false) // Méga demandée : allumée avant de choisir l'attaque
  const go = (s: Screen): void => {
    setScreen(s)
    if (s !== 'moves') setMega(false)
    setCursor(0)
    setTurned(0)
  }
  const act = (action: BattleAction): void => {
    go('main')
    onAct(action)
  }

  const pickItem = (it: NonNullable<BattleView['items']>[number]): void => {
    if (!it.target) return act({ type: 'item', key: it.key })
    setUsing({ key: it.key, name: it.name, revive: Boolean(it.revive), pp: it.pp })
    go('target')
  }
  // objets d'une catégorie du Sac moderne
  const inCategory = (c: BagCategory): Entry[] =>
    c === 'balls'
      ? balls.map(([id, count]) => ({ key: id, label: ballName(id), text: ballName(id), icon: ballNums[id], note: `×${count}`, run: () => act({ type: 'ball', ball: id }) }))
      : (view.items ?? []).filter((it) => bagCategories(it.num ?? -1).includes(c)).map((it) => ({ key: it.key, label: it.name, text: it.name, icon: it.num, note: `×${it.count}`, run: () => pickItem(it) }))
  const pageItems = current === 'bagItems' ? inCategory(category) : []
  const pages = bagPages(pageItems.length)
  const pageAt = Math.min(page, pages - 1)

  let entries: Entry[]
  if (ask && !ask.picking) {
    entries = [
      { key: 'yes', label: `1. ${t.yes}`, run: () => onAct({ type: 'askSwitch', yes: true }) },
      { key: 'no', label: `2. ${t.no}`, run: () => onAct({ type: 'askSwitch', yes: false }) }
    ]
  } else if (learn) {
    entries = learn.known.map((m, i) => ({ key: `${m}-${i}`, label: `${i + 1}. ${m}`, run: () => onAct({ type: 'learn', forget: i }) }))
  } else if (view.safari && current === 'main') {
    // Parc Safari : BALL×n puis les libellés de la ROM (Kanto : APPAT / PIERRE / FUITE ; Hoenn : bloc / APPROCHER / FUITE)
    const sf = view.safari
    const acts: SafariAct[] = sf.acts ?? ['ball', 'bait', 'rock', 'run']
    entries = acts.map((a, i) => {
      const w = sf.menu[i] ?? ''
      const text = a === 'ball' ? `${w}×${sf.balls}` : w
      return { key: a, label: `${i + 1}. ${text}`, short: text, disabled: (a === 'ball' && sf.balls <= 0) || (a === 'block' && !sf.blocks), run: () => (a === 'block' && sf.blockLabels?.length ? go('blocks') : act({ type: 'safari', act: a })) }
    })
  } else if (view.safari && current === 'blocks') {
    // Hoenn : bloc du Coffret à lancer (nom de la ROM et niveau)
    entries = (view.safari.blockLabels ?? []).map((l, i) => ({ key: `block-${i}`, label: `${i + 1}. ${l}`, run: () => act({ type: 'safari', act: 'block', slot: i }) }))
  } else if (current === 'main') {
    entries = [
      { key: 'moves', label: `1. ${t.fight}`, color: MAIN_COLORS[0], run: () => (view.struggle ? act({ type: 'move', index: 0 }) : go('moves')) }, // plus de PP : Lutte tout de suite, comme le jeu
      { key: 'bag', label: `2. ${t.bag}`, color: MAIN_COLORS[1], run: () => go('bag') },
      { key: 'party', label: `3. ${t.partyLabel}`, color: MAIN_COLORS[2], run: () => go('party') },
      // Blanc 2 triple : sur un bout, « Dépl. » prend la place de la fuite (refusée contre un dresseur)
      view.canShift
        ? { key: 'shift', label: `4. ${tr('DÉPL.', 'SHIFT')}`, short: tr('DÉPL.', 'SHIFT'), color: MAIN_COLORS[3], run: () => act({ type: 'shift' }) }
        : { key: 'run', label: `4. ${t.run}`, color: MAIN_COLORS[3], run: () => act({ type: 'run' }) }
    ]
  } else if (current === 'moves') {
    const behind = view.reserve?.find((r) => r?.slot === turned)
    entries = (behind?.moves ?? view.moves).map((m, i) => ({
      key: `${m.name}-${i}`,
      label: `${i + 1}. ${m.name}`,
      sub: `${t.types[m.type] ?? m.type} · PP ${m.pp}/${m.maxPp}${showEffect && m.mult !== undefined ? ` · ${t.effect(m.mult)}` : ''}`,
      color: TYPE_COLOR[m.type],
      disabled: m.disabled || m.pp === 0,
      run: () => act({ type: 'move', index: i, ...(behind ? { rotate: behind.slot } : {}), ...(mega && view.canMega ? { mega: true } : {}) })
    }))
  } else if (current === 'bag' && hudBag) {
    entries = BAG_CATEGORIES.map((c) => {
      const l = BAG_LOOK[c]
      const n = inCategory(c).length
      return {
        key: c,
        label: tr(l.fr, l.en),
        text: tr(l.fr, l.en),
        icon: l.icon,
        color: l.color,
        note: String(n),
        disabled: n === 0,
        run: () => {
          setCategory(c)
          setPage(0)
          go('bagItems')
        }
      }
    })
  } else if (current === 'bagItems') {
    entries = [
      ...pageItems.slice(pageAt * BAG_PAGE, (pageAt + 1) * BAG_PAGE).map((e) => ({ ...e, color: BAG_LOOK[category].color })),
      {
        key: 'page',
        label: '',
        text: `◂ ${pageAt + 1} / ${pages} ▸`,
        center: true,
        disabled: pages < 2,
        run: () => {
          const next = (pageAt + 1) % pages
          setPage(next)
          setCursor(Math.min(BAG_PAGE, pageItems.length - next * BAG_PAGE)) // le curseur reste sur « page »
        }
      },
      { key: 'back', label: '', text: tr('Retour', 'Back'), center: true, run: () => back() }
    ]
  } else if (current === 'ppMove') {
    entries = (view.party[ppTarget]?.moves ?? []).map((m, i) => ({
      key: `${m.name}-${i}`,
      label: `${i + 1}. ${m.name}`,
      text: m.name,
      note: `PP ${m.pp}/${m.maxPp}`,
      sub: `PP ${m.pp}/${m.maxPp}`,
      disabled: m.pp >= m.maxPp,
      run: () => using && act({ type: 'item', key: using.key, target: ppTarget, move: i })
    }))
  } else if (current === 'bag') {
    entries = [
      ...balls.map(([id, count]) => ({ key: id, name: ballName(id), count, run: (): void => act({ type: 'ball', ball: id }) })),
      ...(view.items ?? []).map((it) => ({
        key: it.key,
        name: it.name,
        count: it.count,
        run: (): void => pickItem(it)
      }))
    ].map((e, i) => ({ key: e.key, label: `${i + 1}. ${e.name}`, sub: `x${e.count}`, run: e.run }))
  } else {
    const picking = current === 'target' ? using : null
    let rank = 0
    entries = view.party.map((p, i) => ({ p, i, n: p.ally ? 0 : ++rank })).filter((x) => !x.p.ally).map(({ p, i, n }) => ({
      key: `${p.name}-${i}`,
      label: (
        <span className="flex items-center gap-2">
          {glass && p.dexNum ? <PartyIcon dex={p.dexNum} shiny={Boolean(p.shiny)} female={p.gender === 'F'} look={p.look} /> : null}
          <span>
            {n}. {p.name} {tr('Nv', 'Lv')}{p.level}
            {p.status ? <span className="ml-2 rounded-full bg-slate-600 px-2 text-xs text-white">{t.status[p.status]}</span> : null}
          </span>
        </span>
      ),
      sub: `${p.fainted ? tr('K.O.', 'FNT') : `${tr('PV', 'HP')} ${p.hp}/${p.maxHp}`}${p.active ? tr(' · au combat', ' · in battle') : ''}`,
      disabled: picking ? (picking.pp ? false : picking.revive ? !p.fainted : p.fainted) : p.active || p.fainted,
      run: () => {
        if (!picking) return act({ type: 'switch', index: i })
        if (picking.pp !== 'one') return act({ type: 'item', key: picking.key, target: i })
        setPpTarget(i)
        go('ppMove')
      }
    }))
  }

  // cadres ROM : Équipe et Sac s'ouvrent en plein écran, avec leur propre clavier
  // Sinnoh, cinquième attaque : les écrans de la console
  const dsLearn = !glass && screenDs?.menus?.sheet && screenSlot ? view.learnPrompt?.ds : undefined
  const romScreen = !glass && (!!screenUnys || (!!(screenDs?.menus || menus) && !!ui?.fontNormal && !!ui.font)) && !!screenSlot && !learn && !(ask && !ask.picking) && (current === 'party' || current === 'target' || current === 'bag')

  // Blanc 2, cinquième attaque : l'écran d'apprentissage de sa ROM
  const unysLearn = screenUnys && !glass ? view.learnPrompt?.moves : undefined

  // « Voulez-vous changer de monstre ? » : le curseur démarre sur NON (case 2), le joueur va sur OUI lui-même.
  const askOpen = Boolean(ask && !ask.picking)
  useEffect(() => {
    if (askOpen) setCursor(1)
  }, [askOpen, ask?.next])

  const back = (): void => {
    if (ask)onAct({ type: 'askSwitch', yes: false })
    else if (learn) onAct({ type: 'learn', forget: -1 })
    else if (view.mustSwitch) return
    else if (current === 'ppMove') go('target')
    else if (current === 'target') go(hudBag ? 'bagItems' : 'bag')
    else if (current === 'bagItems') {
      go('bag')
      setCursor(BAG_CATEGORIES.indexOf(category))
    } else go('main')
  }

  // Blanc 2 rotatif : les deux monstres en retrait, cases 4 et 5 du choix d'attaque (un appui montre ses attaques)
  const reserve = current === 'moves' && view.rotation ? (view.reserve ?? []) : null
  const nMoves = entries.length
  const turnTo = (k: 1 | 2): void => {
    setTurned((v) => (v === k ? 0 : k))
    setCursor(0)
  }
  if (reserve) {
    entries = [...entries, ...([1, 2] as const).map((k) => {
      const r = reserve[k - 1]
      return { key: `turn-${k}`, label: `${nMoves + k}. ↻ ${r?.name ?? '-'}`, disabled: !r, run: () => turnTo(k) }
    })]
  }
  // Question « apprendre une attaque » / « changer de monstre » : touches ignorées 400 ms après l'ouverture
  // (et touche maintenue), pour ne pas sauter la question en faisant défiler le texte.
  const promptKey = learn ? `learn-${learn.mon}-${learn.move}` : askOpen ? `ask-${ask?.next ?? ''}` : ''
  const promptOpenedAt = useRef(0)
  useEffect(() => {
    if (promptKey) promptOpenedAt.current = performance.now()
  }, [promptKey])

  // bande dessinée (DS ou Blanc 2) : le curseur suit ses boîtes, RETOUR compris au choix d'attaque
  const inBand = !glass && Boolean(gbaSlot) && !learn && !askOpen && (current === 'main' || current === 'moves')
  const unysBand = inBand && Boolean(unys)
  const dsBand = inBand && !unys && Boolean(ds)
  const backCell = current !== 'moves' ? -1 : unysBand ? entries.length : dsBand ? DS_BACK : -1
  const selected = cursor === backCell ? backCell : Math.min(cursor, Math.max(0, entries.length - 1))

  useEffect(() => {
    if (romScreen || dsLearn || unysLearn) return
    const onKey = (e: KeyboardEvent): void => {
      if (promptKey && (e.repeat || performance.now() - promptOpenedAt.current < 400)) return
      if (isBackKey(e)) {
        if (!e.repeat) back()
        return
      }
      const dir = menuDirection(e.keyCode)
      if (dir) {
        e.preventDefault()
        audio.se('select')
        setCursor((c) => {
          if (askOpen) return yesNoCursor(dir)
          if (current === 'bagItems') return moveBagCursor(Math.min(c, entries.length - 1), dir, entries.length - 2)
          if (dsBand) return nextBox(dsBandBoxes(current === 'main' ? 'actions' : 'moves', entries.length), c, dir)
          if (unysBand && current === 'moves') return unysBandMove(c, dir, nMoves, Boolean(reserve))
          if (reserve) return sideNav(c, dir, nMoves)
          const column = plein && !reserve && (current === 'main' || current === 'moves' || current === 'bag')
          return moveCursor(c, dir, entries.length, column ? 1 : unysBand ? 4 : 2)
        })
        return
      }
      if (isConfirmKey(e.keyCode)) {
        e.preventDefault()
        // touche encore tenue : elle ne valide pas le menu qui vient de s'ouvrir
        if (e.repeat) return
        if (selected === backCell) {
          audio.se('select')
          back()
          return
        }
        const entry = entries[selected]
        if (entry && !entry.disabled) {
          audio.se('select')
          entry.run()
        }
        return
      }
      const n = Number(e.key)
      const entry = entries[n - 1]
      if (n >= 1 && entry && !entry.disabled) entry.run()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const grid = (
    <div className="grid grid-cols-2 gap-2">
      {entries.map((en, i) => (
        <button
          key={en.key}
          type="button"
          tabIndex={-1}
          disabled={en.disabled}
          style={cardTint(en.color, i === selected).style}
          className={cardTint(en.color, i === selected).className}
          onMouseEnter={() => setCursor(i)}
          onClick={(e) => {
            e.currentTarget.blur()
            en.run()
          }}
        >
          {en.label}
          {en.sub ? <span className="block text-xs font-normal text-slate-400">{en.sub}</span> : null}
        </button>
      ))}
    </div>
  )
  const link = 'mt-2 text-sm text-slate-300 underline'

  const megaButton = current === 'moves' && view.canMega && !learn && !askOpen ? <MegaToggle on={mega} slot={gbaSlot} right={plein} onToggle={() => (audio.se('select'), setMega((v) => !v))} /> : null
  if (unysLearn && screenUnys && learn) return createPortal(<UnysBattleLearn kit={screenUnys} mon={learn.mon} moves={unysLearn} onForget={(forget) => onAct({ type: 'learn', forget })} />, document.body)
  if (dsLearn && screenSlot) return createPortal(<DsLearnMenu skin={screenDs as DsMenuSkin} learn={dsLearn} onAnswer={(forget) => onAct({ type: 'learn', forget })} />, screenSlot)
  if (romScreen && screenUnys && screenSlot) {
    return createPortal(
      current === 'bag' ? (
        <UnysBattleBag kit={screenUnys} balls={balls.map(([id, count]) => ({ key: id, name: ballName(id), count }))} items={view.items ?? []} onUse={(key) => entries.find((e) => e.key === key)?.run()} onBack={back} />
      ) : (
        <UnysBattleParty
          kit={screenUnys}
          party={view.party.map((p, index) => ({ ...p, index })).filter((p) => !p.ally)}
          use={current === 'target' ? using : null}
          sendOut={Boolean(view.mustSwitch || ask?.picking)}
          trapped={view.trapped}
          onPick={(i, move) => (current === 'target' && using ? act({ type: 'item', key: using.key, target: i, move }) : act({ type: 'switch', index: i }))}
          onBack={view.mustSwitch && !ask ? null : back}
        />
      ),
      screenSlot
    )
  }
  if (romScreen && ui && screenSlot) {
    const Bag = screenDs?.menus ? DsBagMenu : RomBagMenu
    const partyProps = {
      ui,
      menus: menus!, // l'écran DS ne s'en sert pas ; sans habillage DS, romScreen les exige
      party: view.party.map((p, index) => ({ ...p, index })).filter((p) => !p.ally),
      doubles: Boolean(view.doubles && !view.partner),
      use: current === 'target' ? using : null,
      sendOut: Boolean(view.mustSwitch || ask?.picking),
      onPick: (i: number, move?: number) => (current === 'target' && using ? act({ type: 'item', key: using.key, target: i, move }) : act({ type: 'switch', index: i })),
      onBack: view.mustSwitch && !ask ? null : back
    }
    return createPortal(
      current === 'bag' ? (
        <Bag
          ui={ui}
          menus={menus!}
          balls={balls.map(([id, count]) => ({ key: id, name: ballName(id), count }))}
          items={view.items ?? []}
          onUse={(key) => entries.find((e) => e.key === key)?.run()}
          onBack={back}
        />
      ) : screenDs?.menus ? (
        <DsPartyMenu {...partyProps} trapped={view.trapped} />
      ) : (
        <RomPartyMenu {...partyProps} />
      ),
      screenSlot
    )
  }
  if (hudBag && gbaSlot && !learn && !ask && (current === 'bag' || current === 'bagItems' || current === 'ppMove')) {
    return createPortal(
      <ModernTextbox
        voile={plein}
        layout={current === 'bagItems' ? 3 : 1}
        lines={[current === 'ppMove' ? tr('Quelle attaque ?', 'Which move?') : tr("Quel type d'objet ?", 'What kind of item?')]}
        items={entries.map((en) => ({ label: en.text ?? '', icon: en.icon, note: en.note, center: en.center, color: en.color, disabled: en.disabled, onPick: en.run }))}
        cursor={selected}
        onHover={setCursor}
      />,
      gbaSlot
    )
  }
  if (glass && gbaSlot && !learn && !(ask && !ask.picking) && (current === 'main' || current === 'moves')) {
    return <>{megaButton}{createPortal(
      <ModernTextbox
        voile={plein}
        layout={current === 'main' ? 1 : 2}
        lines={current === 'main' ? [tr(`Que doit faire ${who} ?`, `What will ${who} do?`)] : []}
        items={entries.map((en, i) => {
          // rotatif : les attaques du monstre tourné, puis les deux boutons de rotation
          const k = reserve && i >= nMoves ? ((i - nMoves + 1) as 1 | 2) : undefined
          const moves = view.reserve?.find((r) => r?.slot === turned)?.moves ?? view.moves
          const m = current === 'moves' && !k ? moves[i] : undefined
          return {
            label: k ? `↻ ${reserve?.[k - 1]?.name ?? '-'}` : m ? m.name : (en.short ?? t.shortMain[i]),
            side: k,
            center: !!k,
            color: k && turned === k ? MAIN_COLORS[3] : en.color,
            pp: m ? ([m.pp, m.maxPp] as [number, number]) : undefined,
            type: m ? (t.types[m.type] ?? m.type) : undefined,
            mult: m && showEffect ? m.mult : undefined,
            power: m?.power,
            accuracy: m?.accuracy,
            disabled: en.disabled,
            onPick: en.run
          }
        })}
        cursor={selected}
        onHover={setCursor}
      />,
      gbaSlot
    )}</>
  }
  if (unys && !glass && gbaSlot && !learn && ask && !ask.picking) {
    return <>{megaButton}{createPortal(
      <UnysBandView kit={unys} band={{ kind: 'choice', labels: [t.yes, t.no], foe: [false, false], disabled: [false, false], cursor: selected, back: false }} labels={[t.yes, t.no]} onHover={setCursor} onPick={(i) => entries[i]?.run()} />,
      gbaSlot
    )}</>
  }
  const bandEntry = (i: number): number => (reserve && i >= 4 ? nMoves + i - 4 : i)
  if (unys && !glass && gbaSlot && !learn && (current === 'main' || current === 'moves')) {
    return <>{megaButton}{createPortal(
      <UnysBandView
        kit={unys}
        band={
          current === 'main'
            ? { kind: 'actions', disabled: entries.map((en) => Boolean(en.disabled)), cursor: selected, shift: view.canShift }
            : {
                kind: 'moves',
                // cases de la bande : attaques 0 à 3, puis les deux en retrait en 4 et 5
                cursor: selected === backCell ? UNYS_ON_BACK : reserve && selected >= nMoves ? selected - nMoves + 4 : selected,
                reserve: reserve ? [0, 1].map((k) => ({ name: reserve[k]?.name ?? '', on: turned === k + 1 })) : undefined,
                moves: [0, 1, 2, 3].map((i) => {
                  const m = (view.reserve?.find((r) => r?.slot === turned)?.moves ?? view.moves)[i]
                  // types dans l'ordre du jeu (sans le type « ??? ») ; Fée n'existe pas : Normal
                  const type = m ? Math.max(0, (DS_TYPES.filter((d) => d !== 'mystery') as readonly string[]).indexOf(m.type.toLowerCase())) : -1
                  return m ? { name: m.name, type, typeName: m.type, pp: m.pp, max: m.maxPp, disabled: entries[i]?.disabled } : null
                })
              }
        }
        labels={current === 'moves' ? [0, 1, 2, 3, 4, 5].map((i) => (i < 4 ? (view.reserve?.find((r) => r?.slot === turned)?.moves ?? view.moves)[i]?.name : reserve?.[i - 4]?.name) ?? '') : entries.map((en, i) => (en.key === 'shift' ? tr('Dépl.', 'Shift') : [t.fight, t.bag, t.partyLabel, t.run][i] ?? en.key))}
        onHover={(i) => setCursor(bandEntry(i))}
        onPick={(i) => !entries[bandEntry(i)]?.disabled && entries[bandEntry(i)]?.run()}
        onBack={current === 'moves' ? back : undefined}
      />,
      gbaSlot
    )}</>
  }
  if (ds && gbaSlot && !learn && !(ask && !ask.picking) && (current === 'main' || current === 'moves')) {
    return <>{megaButton}{createPortal(
      current === 'main' ? (
        <DsBattleBand
          skin={ds}
          kind="actions"
          list={entries.map((en) => ({ chip: DS_CHIP[en.key] ?? 'team', text: en.short ? en.short.replace('×', ' ×') : dsMainLabel(en.key), disabled: en.disabled, onPick: en.run }))}
          cursor={selected}
          onHover={setCursor}
        />
      ) : (
        <DsBattleBand
          skin={ds}
          kind="moves"
          moves={entries.map((en, i) => {
            const m = view.moves[i]
            return { name: m.name, type: dsType(m.type), pp: m.pp, max: m.maxPp, disabled: en.disabled, onPick: en.run }
          })}
          cursor={selected}
          onHover={setCursor}
          onBack={back}
        />
      ),
      gbaSlot
    )}</>
  }
  if (!glass && gbaSlot && bandUi?.textbox && !learn && !(ask && !ask.picking) && (current === 'main' || current === 'moves')) {
    const items = entries.map((en) => ({
      label: current === 'main' ? en.short ?? String(t.bigMain[en.key] ?? t.run) : gbaUpper(view.moves[entries.indexOf(en)]?.name ?? ''),
      disabled: en.disabled,
      onPick: en.run
    }))
    while (current === 'moves' && items.length < 4) items.push({ label: '-', disabled: false, onPick: () => undefined })
    const mv = current === 'moves' ? view.moves[selected] : undefined
    return <>{megaButton}{createPortal(
      <GbaTextbox
        ui={bandUi}
        region={frameRegion}
        layout={current === 'main' ? 1 : 2}
        lines={current === 'main' ? [tr('Que doit faire', 'What will'), tr(`${gbaUpper(who)} ?`, `${gbaUpper(who)} do?`)] : []}
        items={items}
        cursor={selected}
        onHover={(i) => i < entries.length && setCursor(i)}
        info={mv ? { pp: mv.pp, maxPp: mv.maxPp, type: gbaUpper(t.types[mv.type] ?? mv.type) } : undefined}
      />,
      gbaSlot
    )}</>
  }

  // « Voulez-vous changer de monstre ? » : petite fenêtre OUI/NON collée en haut à droite de la boîte de texte,
  // comme la console (fenêtre de combat 25,9 4x4 tuiles, réduite comme sur la carte) ; cadre ROM en GBA, menu HUD en moderne
  if (gbaSlot && ask && !ask.picking) {
    return <>{megaButton}{createPortal(
      <div className="pointer-events-none absolute inset-x-0 bottom-full" style={{ containerType: 'inline-size' }}>
        <div className="pointer-events-auto absolute bottom-0 right-0" style={glass ? { right: '0.5rem', bottom: '0.5rem' } : undefined}>
          <ChoiceBox options={[t.yes, t.no]} cursor={selected} onHover={setCursor} onPick={(i) => entries[i]?.run()} unit="calc(100cqw / 240)" romUi={bandUi?.menu ? { frame: bandUi.menu, font: bandUi.fontNormal ?? null } : null} />
        </div>
      </div>,
      gbaSlot
    )}</>
  }
  const body = <>{menuBody()}{megaButton}</>
  // bande de texte (HUD ou GBA) qui remplit le bas de l'écran : Sac, équipe, cible, nouvelle attaque se dessinent
  // dans sa moitié droite (le message reste visible à gauche), au lieu de sous l'écran
  // plein écran : la liste a besoin de plus que la colonne du menu
  if (gbaSlot && plein) {
    return createPortal(
      <div className="pointer-events-auto absolute bottom-0 right-0 overflow-y-auto px-3 pb-3" style={{ width: '170%', maxHeight: '195%', background: 'rgb(var(--hud-panel-rgb) / 0.8)' }}>
        {body}
      </div>,
      gbaSlot
    )
  }
  if (gbaSlot) {
    return createPortal(
      <div className="flex h-full w-full justify-end p-2 pointer-events-none">
        <div
          className={`pointer-events-auto h-full overflow-y-auto px-3 pb-3 ${glass ? '' : 'rounded-lg bg-slate-950/95'}`}
          style={{ flex: '0 0 50%', background: glass ? 'var(--hud-base, #0e0203)' : undefined }}
        >
          {body}
        </div>
      </div>,
      gbaSlot
    )
  }
  return body

  function menuBody(): React.JSX.Element {
  if (learn) {
    return (
      <div className="mt-3">
        <p className="mb-2 text-sm text-slate-200">
          {tr(`${learn.mon} veut apprendre ${learn.move}. Quelle attaque oublier ?`, `${learn.mon} wants to learn ${learn.move}. Which move should be forgotten?`)}
        </p>
        {grid}
        <button type="button" tabIndex={-1} className={link} onClick={back}>
          {tr(`Ne pas apprendre ${learn.move} (Échap)`, `Do not learn ${learn.move} (Esc)`)}
        </button>
      </div>
    )
  }
  if (ask && !ask.picking) return <div className="mt-3">{grid}</div>
  if (current === 'main') return <div className="mt-3">{grid}</div>
  return (
    <div className="mt-3">
      {current === 'target' && using && <p className="mb-2 text-sm text-slate-200">{t.useOn(using.name)}</p>}
      {current === 'bag' && entries.length === 0 ? (
        <p className="text-sm text-slate-300">{view.wild ? tr("Tu n'as plus d'objets utilisables.", 'You have no usable items left.') : tr('Aucun objet utilisable ici.', 'No usable items here.')}</p>
      ) : (
        grid
      )}
      {(!view.mustSwitch || ask) && (
        <button type="button" tabIndex={-1} className={link} onClick={back}>
          {tr('Retour (Échap)', 'Back (Esc)')}
        </button>
      )}
    </div>
  )
  }
}
