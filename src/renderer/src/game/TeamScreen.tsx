import { useCallback, useEffect, useState } from 'react'
import { isBackKey } from './controls'
import { STAT_IDS, type StatId } from '@shared/mon'
import { EGG_DEX, STAT_LABELS, type TeamMonView } from '@shared/team'
import { TYPE_COLOR, TYPE_FR as BATTLE_TYPE_FR } from '@shared/battle'
import { isConfirmKey, menuDirection } from './menuNav'
import ItemIcon from './ItemIcon'
import { eggStepsText } from './eggStepsText'
import { SinnohRibbons } from './sinnohRibbons'
import { eggHint, IvHexagon, ivColor, MonSprite, RibbonList } from './MonSummary'
import { SinnohConditions } from './sinnohConditions'
import MenuFrame from './MenuFrame'
import MonIcon from './MonIcon'
import './team.css'
import { monCardFrom } from '@shared/coop/chat'
import { MON_DRAG_TYPE } from './chat/monDrag'
import { MonFrontOnce } from './gbaMonAnimCanvas'
import type { MonAnims } from '@shared/monAnim'
import EvolutionScreen from './EvolutionScreen'
import MoveLearnPanel from './MoveLearnPanel'
import type { PendingLearn } from '@shared/moveLearn'
import type { EvoInfo } from '@shared/evolution'
import { tr } from '@shared/lang/tr'
import UnysTeam from './unysTeam'
import { MoveText, useMoveDetail } from './MoveInfo'
import { useUnysKit } from './unysKit'
import { followerIndex } from '@shared/follower'
import { followerOff, setFollowerOff } from './follower'

type MenuAction = 'use' | 'give' | 'take' | 'swap' | 'evolve' | 'relearn' | 'follow'
const MENU_ITEMS: { action: MenuAction; label: string }[] = [
  // le monstre qui suit le joueur sur la carte (1er debout de l'équipe)
  { action: 'follow', get label() { return followerOff() ? tr('Faire sortir (il te suit)', 'Let out (follows you)') : tr('Ranger (ne suit plus)', 'Put away (stops following)') } },
  { action: 'use', get label() { return tr('Soin', 'Heal') } },
  { action: 'evolve', get label() { return tr('Évoluer', 'Evolve') } },
  { action: 'relearn', get label() { return tr('Réapprendre une attaque', 'Relearn a move') } },
  { action: 'give', get label() { return tr('Donner un objet', 'Give an item') } },
  { action: 'take', get label() { return tr("Reprendre l'objet", 'Take the item') } },
  { action: 'swap', get label() { return tr('Échanger de place', 'Swap places') } }
]

const FIELD_MOVES = new Set(['flash', 'rocksmash', 'dig']) // attaques utilisables hors combat depuis l'équipe

interface Props {
  pick?: { noEgg: boolean; exclude?: number[]; hint?: string } // mode « choisir un monstre » (pension, échanges, tente) : Entrée choisit, Échap annule ; exclude = places déjà prises
  onPick?: (slot: number) => void
  onFieldMove?: (moveId: string) => void // utiliser une attaque hors combat (Flash...)
  extraMoves?: string[] // attaques utilisables seulement à l'endroit où est le joueur (Coupe devant une porte)
  onClose: () => void
}

const GENDER: Record<string, string> = { M: '♂', F: '♀', N: '' }

// Barre de PV : verte, jaune sous 50 %, rouge sous 20 % (comme le jeu).
function HpBar({ hp, max }: { hp: number; max: number }) {
  const ratio = max > 0 ? Math.max(0, Math.min(1, hp / max)) : 0
  const color = ratio > 0.5 ? 'bg-emerald-400' : ratio > 0.2 ? 'bg-yellow-400' : 'bg-red-500'
  return (
    <div className="tm-hp w-full">
      <b className={color} style={{ width: `${ratio * 100}%` }} />
    </div>
  )
}

// Teinte de la ligne : rien au-dessus de 50 % de PV, puis orange -> rouge, rouge franc si K.O.
function hpTint(hp: number, max: number): { backgroundColor?: string; borderColor?: string } {
  const ratio = max > 0 ? Math.max(0, Math.min(1, hp / max)) : 0
  if (ratio > 0.5) return {}
  const t = ratio / 0.5 // 1 = orange, 0 = rouge
  const hue = Math.round(t * 28) // 0 = rouge, 28 = orange
  const alpha = hp <= 0 ? 0.45 : 0.15 + (1 - t) * 0.2
  return { backgroundColor: `hsla(${hue}, 85%, 45%, ${alpha})`, borderColor: `hsla(${hue}, 85%, 50%, ${hp <= 0 ? 0.9 : 0.4})` }
}

// Couleur d'un type donné en français (l'équipe affiche les types en français).
const typeColorFr = (): Record<string, string> =>
  Object.fromEntries(Object.entries(BATTLE_TYPE_FR).map(([en, fr]) => [fr, TYPE_COLOR[en]]))

// l'effet se voit toujours ; la description seulement sur l'attaque choisie
function CardMoveText({ move, full }: { move: string; full: boolean }) {
  const d = useMoveDetail(move)
  return d ? <MoveText detail={full ? d : { ...d, desc: '' }} className="mt-2 text-[12.5px] leading-snug" /> : null
}

function TypeBadge({ type }: { type: string }) {
  const c = TYPE_COLOR[type] ?? typeColorFr()[type] ?? '#64748b' // nom anglais (= id) ou français
  return (
    <span className="tm-type" style={{ backgroundColor: c }}>
      {type}
    </span>
  )
}

export default function TeamScreen({ onClose, onFieldMove, extraMoves, pick, onPick }: Props) {
  const [team, setTeam] = useState<TeamMonView[] | null>(null)
  const [sel, setSel] = useState(0)
  const [moveSel, setMoveSel] = useState(0) // attaque dont la fiche est dépliée
  const [inMoves, setInMoves] = useState(false) // le clavier parcourt les attaques
  useEffect(() => setMoveSel(0), [sel])
  const [swapFrom, setSwapFrom] = useState<number | null>(null) // mode « échanger » : place choisie en premier
  const [dragFrom, setDragFrom] = useState<number | null>(null)
  const [panel, setPanel] = useState<'use' | 'give' | null>(null) // liste d'objets du sac
  const [bag, setBag] = useState<{ id: string; num: number; name: string; count: number; usable: boolean; pocket: number }[]>([])
  const [menu, setMenu] = useState<{ cursor: number; top: number } | null>(null)
  const [msg, setMsg] = useState('')
  const [evo, setEvo] = useState<EvoInfo | null>(null)
  const [learn, setLearn] = useState<(PendingLearn & { all?: boolean }) | null>(null) // panneau apprendre / réapprendre
  const [forget, setForget] = useState<{ key: string; moves: string[]; verb: string } | null>(null) // CT : attaque à oublier

  const [evoByUid, setEvoByUid] = useState<Record<string, EvoInfo | null>>({}) // évolution possible de chaque équipier
  const [dragMove, setDragMove] = useState<number | null>(null) // attaque qu'on fait glisser
  const unys = useUnysKit() // écrans de Blanc 2 : ils ont leur propre clavier

  const reload = useCallback(async () => {
    const [t, b] = await Promise.all([window.api.getTeam(), window.api.getBag()])
    setTeam(t)
    setBag(b)
    const evos = await Promise.all(t.map((m) => window.api.evoCheck(m.uid).catch(() => null)))
    setEvoByUid(Object.fromEntries(t.map((m, i) => [m.uid, evos[i]])))
  }, [])

  const moveSwap = async (a: number, b: number): Promise<void> => {
    if (a === b) return
    const res = await window.api.swapMoves(sel, a, b)
    if (!res.ok) setMsg(res.message)
    await reload()
  }

  useEffect(() => {
    void reload()
  }, [reload])
  useEffect(() => {
    if (pick?.hint) setMsg(pick.hint)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // Échange deux places de l'équipe ; la sélection suit le monstre déplacé.
  const swap = async (a: number, b: number): Promise<void> => {
    if (a === b) return
    const res = await window.api.swapTeam(a, b)
    setMsg(res.message)
    if (res.ok) {
      setSel(b)
      await reload()
    }
  }

  const useItem = async (key: string, forgetIdx?: number): Promise<void> => {
    const res = await window.api.useBagItem(key, sel, forgetIdx)
    setMsg(res.message)
    if (res.learn) setLearn(res.learn)
    if (res.evo) {
      setPanel(null)
      setEvo(res.evo)
    }
    if (res.forget) setForget({ key, moves: res.forget, verb: res.verb ?? tr('Oublier', 'Forget') })
    else {
      setForget(null)
      if (res.ok) setPanel(null)
      await reload()
    }
  }

  const giveItem = async (key: string): Promise<void> => {
    const res = await window.api.giveItem(sel, key)
    setMsg(res.message)
    if (res.ok) setPanel(null)
    await reload()
  }

  const selEvo = team?.[sel] ? (evoByUid[team[sel].uid] ?? null) : null
  const followSlot = team ? followerIndex(team, false) : -1
  const selEgg = team?.[sel]?.egg === true
  // un oeuf ne peut que changer de place (pas de soin, d'objet, d'évolution...)
  const menuItems = MENU_ITEMS.filter((it) => (selEgg ? it.action === 'swap' : (it.action !== 'evolve' || selEvo) && (it.action !== 'follow' || sel === followSlot)))

  // Menu déroulant d'un monstre (clic droit ou touche d'action).
  const openMenu = useCallback((i: number) => {
    const el = document.querySelector<HTMLElement>(`[data-mon="${i}"]`)
    setSel(i)
    setMenu({ cursor: 0, top: (el?.offsetTop ?? 0) + 24 })
  }, [])

  // Mode « choisir » : un oeuf ne peut pas être confié à la pension.
  const choose = (i: number): void => {
    if (!pick || !team?.[i]) return
    if (pick.noEgg && team[i].egg) {
      setMsg(tr("Un OEUF ne peut pas être confié.", "An EGG can't be left here."))
      return
    }
    if (pick.exclude?.includes(i)) {
      setMsg(tr('Déjà choisi.', 'Already picked.'))
      return
    }
    onPick?.(i)
  }

  const runMenu = (action: MenuAction): void => {
    setMenu(null)
    if (action === 'follow') {
      const off = !followerOff()
      setFollowerOff(off)
      const name = team?.[sel]?.name ?? ''
      setMsg(off ? tr(`${name} est rangé.`, `${name} was put away.`) : tr(`${name} te suit !`, `${name} follows you!`))
    } else if (action === 'evolve') {
      if (selEvo) setEvo(selEvo)
    } else if (action === 'relearn') {
      const uid = team?.[sel]?.uid
      if (uid) setLearn({ uid, moves: [], all: true })
    } else if (action === 'use') setPanel('use')
    else if (action === 'give') setPanel('give')
    else if (action === 'swap') setSwapFrom(sel)
    else if (action === 'take') {
      void window.api.takeItem(sel).then((r) => {
        setMsg(r.message)
        return reload()
      })
    }
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (learn || evo || unys) return
      if (menu) {
        e.preventDefault()
        if (isBackKey(e)) {
          setMenu(null)
          return
        }
        if (isConfirmKey(e.keyCode)) {
          const it = menuItems[menu.cursor]
          if (it) runMenu(it.action)
          return
        }
        const d = menuDirection(e.keyCode)
        if (d === 'up' || d === 'down') {
          const step = d === 'up' ? -1 : 1
          setMenu({ ...menu, cursor: (menu.cursor + step + menuItems.length) % menuItems.length })
        }
        return
      }
      if (isBackKey(e)) {
        if (inMoves) return setInMoves(false)
        onClose()
        return
      }
      if (team && team.length > 0 && isConfirmKey(e.keyCode)) {
        e.preventDefault()
        if (pick) choose(sel)
        else openMenu(sel)
        return
      }
      // flèches, WASD, ZQSD : changer de monstre
      const dir = menuDirection(e.keyCode)
      if (!dir || !team) return
      e.preventDefault()
      // droite : entrer dans la colonne des attaques (haut / bas y choisissent), gauche : revenir aux monstres
      const nMoves = team[sel]?.egg ? 0 : (team[sel]?.moves.length ?? 0)
      if (dir === 'right' && nMoves > 0) return setInMoves(true)
      if (inMoves) {
        if (dir === 'left') setInMoves(false)
        else if (nMoves > 0) setMoveSel((i) => Math.min(nMoves - 1, Math.max(0, i + (dir === 'up' ? -1 : 1))))
        return
      }
      const step = dir === 'up' || dir === 'left' ? -1 : 1
      setSel((s) => Math.min(team.length - 1, Math.max(0, s + step)))
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onClose, team, menu, sel, openMenu, learn, evo, selEvo, unys, inMoves])

  const mon = team?.[sel]
  const [sprite, setSprite] = useState<string | null>(null)
  const [spriteAnim, setSpriteAnim] = useState<MonAnims | undefined>(undefined) // Émeraude : entrée animée
  const monDex = mon ? (mon.egg ? EGG_DEX : mon.dex) : undefined // un oeuf montre l'image d'oeuf
  const monShiny = mon?.egg ? false : mon?.shiny
  const monFemale = !mon?.egg && mon?.gender === 'F'
  const monForm = mon?.egg ? 0 : mon?.form
  useEffect(() => {
    if (monDex === undefined) return
    let alive = true
    setSprite(null)
    void window.api.getBattleSprites(monDex, Boolean(monShiny), { female: monFemale, form: monForm }).then((s) => {
      if (alive) (setSprite(s.front), setSpriteAnim(s.anim))
    })
    return () => {
      alive = false
    }
  }, [monDex, monShiny, monFemale, monForm])
  const statMax = mon && !mon.egg ? Math.max(...STAT_IDS.map((id) => mon.stats[id])) * 1.08 : 1 // la plus haute statistique remplit presque la barre
  const btn = 'rounded-xl bg-slate-700 px-3 py-1 text-sm text-slate-100 hover:bg-slate-600'

  const overlays = (
    <>
      {learn && (
        <MoveLearnPanel
          uid={learn.uid}
          only={learn.all ? undefined : learn.moves}
          onDone={(m) => {
            setLearn(null)
            if (m) setMsg(m)
            void reload()
          }}
        />
      )}
      {evo && !learn && (
        <EvolutionScreen
          evo={evo}
          onDone={(evolved, message) => {
            setEvo(null)
            setMsg(evolved ? message : '')
            void reload()
          }}
        />
      )}
    </>
  )

  if (unys)
    return (
      <>
        <UnysTeam
          kit={unys}
          sprite={sprite}
          anim={spriteAnim}
          team={team}
          sel={sel}
          setSel={setSel}
          busy={Boolean(learn || evo)}
          actions={menuItems}
          run={(a) => runMenu(a as MenuAction)}
          panel={panel}
          closePanel={() => (forget ? setForget(null) : setPanel(null))}
          bag={bag}
          forget={forget}
          useItem={(key, i) => void useItem(key, i)}
          giveItem={(key) => void giveItem(key)}
          msg={msg}
          swapFrom={swapFrom}
          swap={(a, b) => void swap(a, b)}
          endSwap={() => setSwapFrom(null)}
          swapMoves={(a, b) => void moveSwap(a, b)}
          fieldMoves={(m) => m.moves.filter((v) => FIELD_MOVES.has(v.id) || extraMoves?.includes(v.id))}
          onFieldMove={onFieldMove}
          picking={Boolean(pick)}
          choose={choose}
          onClose={onClose}
        />
        {(learn || evo) && <div className="absolute inset-0 z-40">{overlays}</div>}
      </>
    )

  return (
    <MenuFrame fit className="team2 relative">
      {overlays}
      <button type="button" tabIndex={-1} onClick={onClose} className="tm-x absolute right-3 top-3 z-10" title={tr('Fermer (Échap) · ↑↓ : changer de {#Mon}', 'Close (Esc) · ↑↓: switch {#Mon}')}>
        ✕
      </button>
      {team && team.length === 0 && (
        <p className="tm-hint pt-6 text-sm">{tr("Aucun {#Mon} dans l'équipe pour l'instant (le premier arrive avec ton premier combat).", 'No {#Mon} in your team yet (the first one comes with your first battle).')}</p>
      )}
      {team && mon && (
        <div className="flex min-h-0 flex-1 gap-5">
          <div className="relative flex w-[22%] min-w-[190px] shrink-0 flex-col gap-1.5">
            <div className="tm-h">{pick ? tr('Choisis un {#Mon}', 'Choose a {#Mon}') : tr('Équipe', 'Team')}</div>
            {menu && (
              <>
                <div className="fixed inset-0 z-40" onClick={() => setMenu(null)} />
                <div className="tm-panel absolute left-16 z-50 w-56 p-1 shadow-xl" style={{ top: menu.top }}>
                  {menuItems.map((it, k) => (
                    <button
                      key={it.action}
                      type="button"
                      tabIndex={-1}
                      onMouseEnter={() => setMenu({ ...menu, cursor: k })}
                      onClick={() => runMenu(it.action)}
                      className={`block w-full px-2 py-1 text-left text-sm ${k === menu.cursor ? 'bg-[rgb(var(--tm)/0.4)] text-white' : 'text-slate-100'}`}
                    >
                      {it.label}
                    </button>
                  ))}
                </div>
              </>
            )}
            {team.map((m, i) => (
              <button
                key={m.uid}
                data-mon={i}
                type="button"
                tabIndex={-1}
                draggable={!pick}
                onDragStart={(e) => {
                  setDragFrom(i)
                  // glisser vers le chat coop : la fiche du monstre (IV, talent, nature, attaques)
                  e.dataTransfer.setData(MON_DRAG_TYPE, JSON.stringify(monCardFrom(m)))
                }}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => {
                  if (dragFrom !== null) void swap(dragFrom, i)
                  setDragFrom(null)
                }}
                onDragEnd={() => setDragFrom(null)}
                onClick={(e) => {
                  e.currentTarget.blur()
                  if (swapFrom !== null) {
                    void swap(swapFrom, i)
                    setSwapFrom(null)
                  } else setSel(i)
                }}
                onContextMenu={(e) => {
                  e.preventDefault()
                  if (pick) return
                  setSwapFrom(null)
                  openMenu(i)
                }}
                className={`tm-card max-h-24 flex-1 ${swapFrom === i ? 'swap' : i === sel ? 'on' : ''} ${dragFrom === i ? 'opacity-50' : ''}`}
                style={m.egg || i === sel || swapFrom === i ? undefined : hpTint(m.hp, m.stats.hp)}
              >
                {m.egg ? <MonSprite dex={m.dex} egg shiny={false} className="h-14 w-14 shrink-0" /> : <MonIcon n={m.dex} form={m.form} className="tm-ic" />}
                <span className="flex min-w-0 flex-1 flex-col gap-1">
                  <span className="flex items-center gap-1.5">
                    <span className="nm">
                      {m.shiny && !m.egg ? '★ ' : ''}
                      {m.name}
                    </span>
                    {!m.egg && (
                      <span className="tm-sub shrink-0 text-[13px]">
                        {tr('N.', 'Lv.')}
                        {m.level}
                      </span>
                    )}
                  </span>
                  {m.egg && m.eggSteps !== undefined && <span className="tm-sub truncate text-[12px]">{tr(`≈ ${m.eggSteps} pas`, `≈ ${m.eggSteps} steps`)}</span>}
                  {!m.egg && (
                    <>
                      <span className="flex min-w-0 items-center gap-1">
                        {m.types.map((t) => (
                          <TypeBadge key={t} type={t} />
                        ))}
                        <span className="flex-1" />
                        {m.heldItemNum ? (
                          <span title={m.heldItem}>
                            <ItemIcon n={m.heldItemNum} />
                          </span>
                        ) : null}
                      </span>
                      <span className="flex items-center gap-2">
                        <HpBar hp={m.hp} max={m.stats.hp} />
                        <span className="tm-sub shrink-0 text-[11px]">
                          {m.hp}/{m.stats.hp}
                        </span>
                      </span>
                    </>
                  )}
                </span>
              </button>
            ))}
            <div className="tm-hint">
              {pick ? tr("Entrée : choisir · Échap : annuler", "Enter: choose · Esc: cancel") : tr('Clic droit : menu · glisser : échanger', 'Right-click: menu · drag: swap')}
            </div>
            {pick && team.length > 0 && (
              <button type="button" tabIndex={-1} onClick={() => choose(sel)} className="tm-pick">
                {tr('Choisir (Entrée)', 'Choose (Enter)')}
              </button>
            )}
          </div>

          <div className="flex min-w-0 flex-1 flex-col gap-2.5 overflow-y-auto overflow-x-hidden">
            {msg && <p className="text-[var(--accent)]">{msg}</p>}
            {panel && (
              <div className="tm-panel max-h-48 shrink-0 overflow-auto">
                <div className="tm-sub mb-1">
                  {panel === 'use' ? tr('Utiliser sur ', 'Use on ') : tr('Donner à ', 'Give to ')}
                  {mon.name} :
                </div>
                {forget ? (
                  <div className="flex flex-col gap-1">
                    {forget.moves.map((m, i) => (
                      <button key={m + i} type="button" tabIndex={-1} className={btn} onClick={() => void useItem(forget.key, i)}>
                        {forget.verb} {m}
                      </button>
                    ))}
                  </div>
                ) : (
                  bag
                    .filter((b) => (panel === 'use' ? b.usable : b.pocket !== 2))
                    .map((b) => (
                      <button
                        key={b.id}
                        type="button"
                        tabIndex={-1}
                        className="flex w-full items-center gap-2 px-2 py-1 text-left text-sm hover:bg-[rgb(var(--tm)/0.2)]"
                        onClick={() => void (panel === 'use' ? useItem(b.id) : giveItem(b.id))}
                      >
                        <ItemIcon n={b.num} />
                        <span className="flex-1">{b.name}</span>
                        <span className="text-slate-400">× {b.count}</span>
                      </button>
                    ))
                )}
              </div>
            )}
            {mon.egg ? (
              <div className="flex items-center gap-4 pt-4">
                <div className="tm-halo h-40 w-40 shrink-0">{sprite && <img src={sprite} alt="" className="h-32 w-32" />}</div>
                <div>
                  <div className="text-2xl font-bold text-white">{tr('OEUF', 'EGG')}</div>
                  <div className="text-sm text-slate-300">{eggHint(mon.eggCycles ?? 0)}</div>
                  <div className="tm-hint mt-1">{mon.eggSteps !== undefined ? eggStepsText(mon.eggSteps) : tr('Marche pour le faire éclore.', 'Walk to hatch it.')}</div>
                </div>
              </div>
            ) : (
              <>
                <div className="flex shrink-0 items-center gap-4">
                  <div className="tm-halo h-40 w-40 shrink-0">{sprite && <MonFrontOnce anim={spriteAnim} src={sprite} alt={mon.species} className="h-40 w-40" />}</div>
                  <div className="min-w-0">
                    <div className="flex items-baseline gap-2.5">
                      <span className="truncate text-3xl font-bold text-white">
                        {mon.shiny ? '★ ' : ''}
                        {mon.name}
                      </span>
                      <span className="shrink-0 text-lg text-[rgb(var(--tm-soft))]">
                        {GENDER[mon.gender]} {tr('N.', 'Lv.')}
                        {mon.level}
                      </span>
                    </div>
                    <div className="mt-1.5 flex flex-wrap items-center gap-2">
                      {mon.types.map((t) => (
                        <TypeBadge key={t} type={t} />
                      ))}
                      <span className="tm-sub">
                        {mon.species} {tr('n°', 'No.')}
                        {mon.dex} · {tr('PV', 'HP')} {mon.hp} / {mon.stats.hp}
                      </span>
                    </div>
                    <div className="mt-1.5 w-56">
                      <HpBar hp={mon.hp} max={mon.stats.hp} />
                    </div>
                    <div className="mt-2 text-[13px] leading-relaxed text-slate-300">
                      {tr('Nature', 'Nature')} <b className="text-white">{mon.nature}</b> · {tr('Talent', 'Ability')} <b className="text-white">{mon.ability}</b>
                      {mon.heldItem && (
                        <span className="ml-1 inline-flex items-center gap-1 align-middle">
                          · {tr('Objet', 'Item')} {mon.heldItemNum ? <ItemIcon n={mon.heldItemNum} /> : null}
                          <b className="text-white">{mon.heldItem}</b>
                        </span>
                      )}
                      {mon.status ? tr(` · Statut : ${mon.status}`, ` · Status: ${mon.status}`) : ''}
                      <br />
                      {tr(`Capturé avec ${mon.ball} · Dresseur d'origine ${mon.originTrainer}`, `Caught with ${mon.ball} · Original Trainer ${mon.originTrainer}`)}
                      {mon.metLocation && <> · {mon.metLocation}</>}
                      {mon.hmOnly && <> {tr('· Exception CS (ne combat pas)', '· HM exception (does not battle)')}</>}
                      {mon.link && <> · {mon.link}</>}
                    </div>
                  </div>
                </div>
                <div className="tm-h">{tr('Statistiques', 'Stats')}</div>
                <table className="tm-stats shrink-0">
                  <thead>
                    <tr>
                      <th>Stat</th>
                      <th className="pr-3 text-right">{tr('Valeur', 'Value')}</th>
                      <th />
                      <th className="text-right" title={tr("Valeurs individuelles, cachées dans le jeu d'origine (0 à 31)", 'Individual Values, hidden in the original game (0 to 31)')}>
                        IV
                      </th>
                      <th className="text-right" title={tr("Points d'effort", 'Effort Values')}>
                        EV
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {STAT_IDS.map((id: StatId) => (
                      <tr key={id}>
                        <td>
                          {STAT_LABELS[id]}
                          {mon.natureUp === id && <span className="text-red-300"> ▲</span>}
                          {mon.natureDown === id && <span className="text-sky-300"> ▼</span>}
                        </td>
                        <td className="pr-3 text-right font-bold text-white">{mon.stats[id]}</td>
                        <td className="w-[42%]">
                          <div className="tm-bar">
                            <b style={{ width: `${(mon.stats[id] / statMax) * 100}%` }} />
                          </div>
                        </td>
                        <td className={`text-right font-bold ${ivColor(mon.ivs[id])}`}>{mon.ivs[id]} / 31</td>
                        <td className="text-right text-slate-400">{mon.evs[id]}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <div className="flex min-h-[150px] flex-1 items-center justify-center gap-6">
                  <IvHexagon ivs={mon.ivs} className="h-52 w-52" />
                  <RibbonList ribbons={mon.contestRibbons} artist={mon.artistRibbon} />
                  <SinnohConditions cond={mon.cond} />
                </div>
                <SinnohRibbons ribbons={mon.sinnohRibbons} ids={mon.dsRibbons} />
              </>
            )}
          </div>

          {!mon.egg && (
            <div className="flex w-[26%] min-w-[230px] shrink-0 flex-col gap-2.5 overflow-y-auto overflow-x-hidden pr-1">
              <div className="tm-h mr-10">{tr('Attaques', 'Moves')}</div>
              {mon.moves.map((m, k) => (
                <div
                  key={m.name}
                  draggable
                  data-move-card={k === moveSel || undefined}
                  onMouseEnter={() => setMoveSel(k)}
                  onClick={() => setMoveSel(k)}
                  ref={k === moveSel && inMoves ? (el) => el?.scrollIntoView({ block: 'nearest' }) : undefined}
                  onDragStart={() => setDragMove(k)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => {
                    if (dragMove !== null) void moveSwap(dragMove, k)
                    setDragMove(null)
                  }}
                  onDragEnd={() => setDragMove(null)}
                  title={tr('Glisse une attaque sur une autre pour changer leur ordre', 'Drag a move onto another to change their order')}
                  className={`tm-move shrink-0 ${dragMove === k ? 'opacity-50' : ''} ${k === moveSel && inMoves ? 'brightness-150' : ''}`}
                  style={{ '--c': typeColorFr()[m.type] ?? TYPE_COLOR[m.type] } as React.CSSProperties}
                >
                  <div className="n">{m.name}</div>
                  <span className="pp">
                    PP {m.pp}/{m.maxPp}
                  </span>
                  <div className="d">
                    <TypeBadge type={m.type} />
                    {m.category} · {tr('Puiss.', 'Pow.')} {m.power || '—'} · {tr('Préc.', 'Acc.')} {m.accuracy || '—'}
                    {onFieldMove && (FIELD_MOVES.has(m.id) || extraMoves?.includes(m.id)) && (
                      <button type="button" tabIndex={-1} className="tm-act" onClick={() => onFieldMove(m.id)}>
                        {tr('Utiliser', 'Use')}
                      </button>
                    )}
                  </div>
                  <CardMoveText move={m.id} full={k === moveSel} />
                </div>
              ))}
              {!pick && (
                <button type="button" tabIndex={-1} className="tm-relearn shrink-0" onClick={() => setLearn({ uid: mon.uid, moves: [], all: true })}>
                  <span className="plus">+</span>
                  <span>
                    <span className="t block">{tr('Réapprendre une attaque', 'Relearn a move')}</span>
                    <span className="tm-sub block">{tr('Retrouver une attaque oubliée', 'Get back a forgotten move')}</span>
                  </span>
                </button>
              )}
              {selEvo && !pick && (
                <button type="button" tabIndex={-1} className="tm-pick shrink-0" onClick={() => setEvo(selEvo)}>
                  {tr('Évoluer', 'Evolve')}
                </button>
              )}
              <div className="mt-1 flex flex-wrap items-center gap-2 text-[13px] text-slate-300">
                {tr('Puissance Cachée', 'Hidden Power')} <TypeBadge type={mon.hiddenPower.type} /> <b className="text-white">{mon.hiddenPower.power}</b>
              </div>
              <div className="flex-1" />
              <div className="tm-hint">{tr("→ : détail des attaques · glisse pour changer l'ordre", '→: move details · drag to reorder')}</div>
            </div>
          )}
        </div>
      )}
    </MenuFrame>
  )
}
