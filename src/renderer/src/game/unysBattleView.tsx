// Combat de Blanc 2 sur la scène : cadres de PV, bande du bas (message, menu, attaques, cibles), Balls d'équipe et
// montée de niveau, dessinés par shared/unysBattleDraw avec les images de la ROM.
import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { BattleMon, TargetPrompt, TrayBall } from '@shared/battle'
import type { Box, Img } from '@shared/dsImg'
import type { DsStatus } from '@shared/dsUi'
import type { LevelStats } from '@shared/levelStats'
import { hpColorRow } from '@shared/battleUi'
import { snapTo } from '@shared/pixelFit'
import { tr } from '@shared/lang/tr'
import { unysBand, unysGauge, unysGaugeBox, unysWrap, UNYS_GAUGE, type UnysBand, type UnysBattleShape } from '@shared/unysBattleDraw'
import { unysAbility, unysLevelBox, unysTray, UNYS_LEVEL_BOX } from '@shared/unysBattleExtras'
import { audio, SE } from '../audio'
import { isBackKey } from './controls'
import { isConfirmKey, menuDirection, moveCursor } from './menuNav'
import DsCanvas from './DsCanvas'
import { useAnimatedExp } from './HealthBox'
import { useTrayPose } from './PartyTray'
import { usePixelBox } from './usePixelBox'
import { battleScale } from './dsSkin'
import { dockFit } from '@shared/dsDock'
import type { ShownAbility } from './useBattlePlayback'
import { useUnysKit, type UnysSkinKit } from './unysKit'
import { useBandSkins } from './framePack'

interface Place { width: number; height: number; k: number; dpr: number; x: number; y: number }

/** Calque posé sur la scène : un pixel de la console y vaut autant que dans la bande du bas. */
function useScene(key: string): [(el: HTMLDivElement | null) => void, Place | null] {
  const [el, setEl] = useState<HTMLDivElement | null>(null)
  const box = usePixelBox(el, (r, dpr) => ({ k: battleScale(r.width, dpr), x: r.left, y: r.top }), key)
  return [setEl, box]
}

const abs = (at: Place, x: number, y: number): React.CSSProperties => ({ position: 'absolute', left: x + snapTo(at.x + x, at.dpr), top: y + snapTo(at.y + y, at.dpr) })

// L'écran de la console fait 192 de haut ; notre scène s'arrête à 144, où commence la boîte de texte.
const SCENE_H = 144

// Coup reçu, comme sur la console : le cadre rougit trois fois (8 images pour aller, 8 pour revenir).
const FLASH = 48

function useHitFlash(hp: number): number {
  const last = useRef(hp)
  const [t, setT] = useState<number | null>(null)
  useEffect(() => {
    if (hp < last.current) setT((v) => v ?? 0)
    last.current = hp
  }, [hp])
  useEffect(() => {
    if (t === null) return
    const id = requestAnimationFrame(() => setT(t + 1 < FLASH ? t + 1 : null))
    return () => cancelAnimationFrame(id)
  }, [t])
  if (t === null) return 0
  const p = t % 16
  return p < 8 ? p : 16 - p
}

function Gauge({ kit, mon, pos, shape, caught, at, side }: { kit: UnysSkinKit; mon: BattleMon; pos: number; shape: UnysBattleShape; caught: boolean; at: Place; side: number }) {
  const exp = useAnimatedExp(mon.level, mon.expPct ?? 0)
  const step = Math.floor(exp * 80)
  const status = mon.status ? ((mon.status === 'tox' ? 'psn' : mon.status) as DsStatus) : undefined
  const foe = pos % 2 === 1
  const flash = useHitFlash(mon.hpBar ?? mon.hp)
  const img = useMemo(
    () => unysGauge(kit, foe, shape, { name: mon.name, gender: mon.gender, level: mon.level, hp: mon.hp, bar: mon.hpBar ?? mon.hp, max: mon.maxHp, exp: step / 80, status, caught, flash }),
    [kit.art, foe, shape, mon.name, mon.gender, mon.level, mon.hp, mon.hpBar, mon.maxHp, step, status, caught, flash] // eslint-disable-line react-hooks/exhaustive-deps
  )
  const u = at.k / at.dpr
  // place et taille du cadre dans la scène (en points DS), élargie des deux côtés sur les grands écrans
  const box = unysGaugeBox(shape, pos, at.width / u, at.height / u)
  return <DsCanvas cover img={img} k={at.k * box.k} dpr={at.dpr} style={abs(at, box.x * u + (foe ? -side : side), box.y * u)} />
}

export function UnysHealthLayer({ kit, mons, visible, doubles, caught, edge, sceneW, ability, shape: multi }: { shape?: 'triple' | 'rotation'; ability: ShownAbility | null; kit: UnysSkinKit; mons: (BattleMon | null)[]; visible: boolean[]; doubles: boolean; caught: boolean; edge: number; sceneW: number }) {
  const [ref, at] = useScene(String(edge))
  const shape: UnysBattleShape = multi ?? (doubles ? 'double' : 'single')
  // PV bas (barre rouge, après sa descente) : la musique d'alerte remplace celle du combat
  const red = mons.some((m, pos) => pos % 2 === 0 && !!m && visible[pos] && m.hpBar === undefined && m.hp > 0 && hpColorRow(Math.max(1, Math.floor((m.hp * 48) / m.maxHp)), 48) === 3)
  useEffect(() => void audio.lowHpMusic(red), [red])
  return (
    <div ref={ref} className="pointer-events-none absolute inset-0">
      {at && mons.map((mon, pos) => mon && visible[pos] && <Gauge key={`${pos}:${mon.name}`} kit={kit} mon={mon} pos={pos} shape={shape} caught={pos % 2 === 1 && !doubles && caught} at={at} side={(edge * at.width) / sceneW} />)}
      {at && ability && <Ability key={ability.key} kit={kit} shown={ability} at={at} side={(edge * at.width) / sceneW} />}
    </div>
  )
}

export function UnysTray({ kit, side, balls, leaving }: { kit: UnysSkinKit; side: 'player' | 'foe'; balls: TrayBall[]; leaving: boolean }) {
  const pose = useTrayPose(side, balls)
  const [ref, at] = useScene(side)
  const foe = side === 'foe'
  const frame: Record<TrayBall, 0 | 1 | 2 | 3> = { empty: 0, ok: 1, status: 2, fainted: 3 }
  const img = unysTray(kit, foe, balls.map((b) => frame[b]), pose.balls, pose.bar)
  const u = at ? at.k / at.dpr : 0
  return (
    <div ref={ref} className="pointer-events-none absolute inset-0 overflow-hidden" style={{ opacity: leaving ? 0 : 1, transition: 'opacity 270ms linear' }}>
      {at && <DsCanvas img={img} k={at.k} dpr={at.dpr} style={abs(at, foe ? 0 : at.width - 256 * u, foe ? 0 : at.height - SCENE_H * u)} />}
    </div>
  )
}

// ses deux bruitages (numéros de la ROM, noms vérifiés dans l'archive son) : l'arrivée, puis l'éclair
const ABILITY_SE = { slide: 1395, flash: 2061 }

/** Fenêtre de talent : elle glisse en 8 images depuis son bord, clignote en blanc, puis s'en va. */
function Ability({ kit, shown, at, side }: { kit: UnysSkinKit; shown: ShownAbility; at: Place; side: number }) {
  const foe = shown.side === 1
  const [t, setT] = useState(0)
  useEffect(() => {
    if (t === 0) void audio.playSe(ABILITY_SE.slide)
    if (t === 25) void audio.playSe(ABILITY_SE.flash)
    if (t > 100) return
    const id = requestAnimationFrame(() => setT(t + 1))
    return () => cancelAnimationFrame(id)
  }, [t])
  const img = useMemo(() => unysAbility(kit, foe, kit.art.abilities[shown.num]?.name ?? '', shown.mon), [kit.art, foe, shown.num, shown.mon])
  if (t > 100) return null
  const u = at.k / at.dpr
  const slide = Math.max(0, 8 - t) * 18
  // places du jeu : la nôtre à gauche à y 112, celle d'en face à droite à y 48
  const x = foe ? at.width + side - (256 - 120 - slide) * u : -slide * u - side
  const y = foe ? 48 * u : at.height - (SCENE_H - 100) * u
  return <DsCanvas img={img} k={at.k} dpr={at.dpr} style={{ ...abs(at, x, y), filter: t >= 25 && t < 41 ? `brightness(${1 + (41 - t) / 8})` : undefined }} />
}

// ---------------------------------------------------------------- bande sous la scène

export function UnysBandView({ kit, band, labels, onHover, onPick, onBack }: { kit: UnysSkinKit; band: UnysBand; labels?: string[]; onHover?: (i: number) => void; onPick?: (i: number) => void; onBack?: () => void }) {
  const [slot, setSlot] = useState<HTMLDivElement | null>(null)
  const box = usePixelBox(
    slot,
    (r, dpr) => {
      const f = dockFit(r.width, r.height, dpr)
      const x = (r.width - (f.cols * f.k) / dpr) / 2
      const y = r.height - (f.rows * f.k) / dpr
      return { k: f.k, x: x + snapTo(r.left + x, dpr), y: y + snapTo(r.top + y, dpr) }
    },
    'unys-band'
  )
  const { cols, rows } = box ? dockFit(box.width, box.height, box.dpr) : { cols: 256, rows: 48 }
  const scene = useMemo(() => unysBand(kit, cols, rows, band), [kit.art, cols, rows, JSON.stringify(band)]) // eslint-disable-line react-hooks/exhaustive-deps
  const hit = (b: Box, key: string | number, label: string, pick: () => void, hover?: () => void): React.JSX.Element => (
    <button
      key={key}
      type="button"
      tabIndex={-1}
      aria-label={label}
      className="absolute cursor-pointer bg-transparent"
      style={{ left: `${(b.x / cols) * 100}%`, top: `${(b.y / rows) * 100}%`, width: `${(b.w / cols) * 100}%`, height: `${(b.h / rows) * 100}%` }}
      onMouseEnter={hover}
      onClick={(e) => (e.currentTarget.blur(), pick())}
    />
  )
  return (
    <div ref={setSlot} className="relative h-full w-full">
      {box && (
        <div className="absolute" style={{ left: box.x, top: box.y, width: (cols * box.k) / box.dpr, height: (rows * box.k) / box.dpr }}>
          <DsCanvas img={scene.img} k={box.k} dpr={box.dpr} />
          {onPick && scene.boxes.map((b, i) => b && hit(b, i, labels?.[i] ?? '', () => onPick(i), () => onHover?.(i)))}
          {onBack && scene.back && hit(scene.back, 'back', tr('Retour', 'Back'), onBack)}
        </div>
      )}
    </div>
  )
}

/** La boîte de texte du combat. */
export function UnysMessage({ kit, text }: { kit: UnysSkinKit; text: string }) {
  return <UnysBandView kit={kit} band={{ kind: 'message', lines: unysWrap(kit, text).slice(-2) }} />
}

/** Choix de la cible : adversaires en haut, alliés en bas. */
export function UnysTargets({ prompt, onPick, slot }: { prompt: TargetPrompt; onPick: (index: number) => void; slot: HTMLElement }) {
  const kit = useBandSkins(null, useUnysKit()).unys
  const [cursor, setCursor] = useState(0)
  const cells = [...prompt.options.map((o, index) => ({ ...o, index }))].sort((a, b) => b.side - a.side)
  const foes = cells.filter((c) => c.side === 1)
  // à trois : la grille de la console, en face (de droite à gauche) au-dessus, les siens en dessous
  const three = prompt.three === true
  const list = three
    ? [2, 1, 0].map((s) => foes.find((c) => c.slot === s) ?? null).concat([0, 1, 2].map((s) => cells.find((c) => c.side === 0 && c.slot === s) ?? null))
    : [...foes, ...(foes.length === 1 && cells.length > 1 ? [null] : []), ...cells.filter((c) => c.side === 0)]
  const columns = three ? 3 : 2
  const at = list[cursor] ? cursor : list.findIndex(Boolean)
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      const dir = menuDirection(e.keyCode)
      if (isBackKey(e)) onPick(-1)
      else if (dir) setCursor(() => {
        // cases vides sautées ; sinon la case occupée de la même rangée
        let next = moveCursor(at, dir, list.length, columns)
        if (!list[next]) next = moveCursor(next, dir, list.length, columns)
        if (!list[next] && (dir === 'up' || dir === 'down')) next = list.findIndex((c, i) => c && Math.floor(i / columns) === (dir === 'up' ? 0 : 1))
        return list[next] ? next : at
      })
      else if (isConfirmKey(e.keyCode)) {
        e.preventDefault()
        const chosen = list[at]
        if (chosen && !e.repeat) onPick(chosen.index)
      } else if (Number(e.key) >= 1 && Number(e.key) <= prompt.options.length) onPick(Number(e.key) - 1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })
  if (!kit) return null
  return createPortal(
    <UnysBandView
      kit={kit}
      band={{ kind: 'choice', labels: list.map((c) => c?.label ?? ''), foe: list.map((c) => c?.side === 1), disabled: list.map(() => false), cursor: at, back: true, columns }}
      labels={list.map((c) => c?.label ?? '')}
      onHover={setCursor}
      onPick={(i) => list[i] && onPick(list[i]!.index)}
      onBack={() => onPick(-1)}
    />,
    slot
  )
}

// ---------------------------------------------------------------- montée de niveau

export function UnysLevelUp({ kit, stats, edge, sceneW, onDone }: { kit: UnysSkinKit; stats: LevelStats; edge: number; sceneW: number; onDone: () => void }) {
  const [ref, at] = useScene(String(edge))
  const [totals, setTotals] = useState(false)
  const next = (): void => {
    void audio.playSe(SE.select)
    if (totals) onDone()
    else setTotals(true)
  }
  useEffect(() => {
    const key = (e: KeyboardEvent): void => {
      if (!isConfirmKey(e.keyCode) && !isBackKey(e)) return
      e.preventDefault()
      e.stopImmediatePropagation()
      if (!e.repeat) next()
    }
    window.addEventListener('keydown', key, true)
    return () => window.removeEventListener('keydown', key, true)
  })
  const labels = kit.art.battle.texts.stats
  const img: Img = unysLevelBox(kit, labels, stats.before, stats.after, totals)
  const u = at ? at.k / at.dpr : 0
  return (
    <div ref={ref} className="pointer-events-none absolute inset-0 z-20">
      {at && <DsCanvas img={img} k={at.k} dpr={at.dpr} style={abs(at, at.width + (edge * at.width) / sceneW - (256 - UNYS_LEVEL_BOX.x) * u, UNYS_LEVEL_BOX.y * u)} />}
      {createPortal(<button type="button" aria-label={tr('Continuer', 'Continue')} className="fixed inset-0 z-[91] bg-transparent" onClick={next} />, document.body)}
    </div>
  )
}
