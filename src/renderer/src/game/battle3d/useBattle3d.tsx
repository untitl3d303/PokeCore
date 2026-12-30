// Combat du jeu affiché en 3D : moteur, terrain et sons d'Ultra-Soleil, posés sous l'interface habituelle. Au
// moindre échec (ROM, modèle, WebGL), tout le combat revient à l'affichage habituel.
import { useCallback, useEffect, useRef, useState } from 'react'
import type { BattleEvent, BattleMon, BattleView } from '@shared/battle'
import { TERRAIN } from '@shared/battleBg'
import { audio } from '../../audio'
import { playCry } from '../../audio/gen7Sound'
import type { Models } from '../../game3d/battle/assets'
import { RomFx } from '../../game3d/battle/romFx'
import type { BallRequest } from './ball3d'
import { leave, take, type Prelude } from './prelude'
import { Stage3d, type ScreenRect } from './stage3d'
import { lookOf, type Spot3d } from './spots'

export interface Battle3dQuery {
  group: number
  index: number
  onTallGrass: boolean
  onWater?: boolean
  tileBeh?: number
  trainerId?: number
  species?: number
  /** Arène ou duel entre joueurs : pas de carte */
  duel: boolean
  /** combat que la 3D ne montre pas (triple, rotatif, Parc Safari) */
  unsupported: boolean
}

export interface Battle3d {
  /** la 3D remplace décor, monstres et animations d'attaque */
  on: boolean
  /** réponse du réglage pas encore arrivée */
  pending: boolean
  /** terrain et premiers modèles posés */
  ready: boolean
  layer: React.JSX.Element | null
  sync(spots: Record<string, Spot3d | undefined>, view: BattleView | null, doubles: boolean, choosing: boolean): void
  event(ev: BattleEvent, extra?: { status?: boolean; heal?: boolean; animArg?: number; mega?: boolean }): Promise<void> | null
  /** lancer de Ball (envoi, rappel, capture) ; la promesse se termine même si la Ball ne se charge pas */
  ball(req: BallRequest, mon: BattleMon | null, onOut?: () => void): Promise<void>
  sparkle(pos: number): void
  /** rectangles des combattants à l'écran, en pixels de la page */
  rects(): ScreenRect[]
  /** centre et sol d'un combattant, dans les unités de la scène 2D `el` (w x h) */
  spot(pos: number, el: HTMLElement | null, w: number, h: number): { x: number; y: number; ground: number } | null
}

const LOAD_LIMIT_MS = 15000
/** attente la plus longue de la matière refaite des adversaires, derrière le noir */
const DRESS_MS = 2300

export function useBattle3d(q: Battle3dQuery): Battle3d {
  const [wanted, setWanted] = useState<boolean | null>(null)
  const [failed, setFailed] = useState(false)
  const [ready, setReady] = useState(false)
  const [, setGrounded] = useState(false) // terrain posé : un rendu de plus pour que sync reparte
  const host = useRef<HTMLDivElement>(null)
  const layer = useRef<HTMLDivElement>(null)
  const live = useRef<{ stage: Stage3d; models: Models; grounded: boolean; lead: Promise<unknown> | null; team: boolean; dressBy?: number } | null>(null)
  const on = wanted === true && !failed && !q.unsupported

  useEffect(() => {
    let alive = true
    void window.api.battle7
      .wanted()
      .catch(() => false)
      .then((v) => alive && setWanted(v))
    return () => {
      alive = false
    }
  }, [])

  const fail = useCallback((why: string) => {
    console.warn('combat 3D abandonné :', why)
    setFailed(true)
  }, [])

  useEffect(() => {
    if (!on) return
    let dead = false
    let scene: Prelude
    try {
      scene = take({
        group: q.group, index: q.index, onTallGrass: q.onTallGrass, onWater: q.onWater, tileBeh: q.tileBeh,
        trainerId: q.trainerId, species: q.species, duel: q.duel
      })
    } catch (e) {
      return fail(String(e))
    }
    const { engine, models } = scene
    host.current!.append(scene.canvas)
    // reprise d'une scène déjà montée : les combattants seront reposés
    for (const id of engine.monIds()) engine.removeMon(id)
    const fx = new RomFx()
    const stage = new Stage3d(engine, layer.current!, models, fx, 'singles', { message: () => {}, show: () => {} })
    stage.onFail = fail
    engine.start()
    live.current = { stage, models, grounded: false, lead: null, team: false, dressBy: scene.dressBy }
    // cris d'Ultra-Soleil quand ils existent ; le même deux fois de suite n'est joué qu'une fois
    const heard = new Map<number, number>()
    audio.cryFirst = async (species) => {
      if (performance.now() - (heard.get(species) ?? -1e9) < 900) return true
      heard.set(species, performance.now())
      return playCry(species).catch(() => false)
    }
    void scene.ground.then((why) => {
      if (dead) return
      if (why !== null) return fail(why)
      live.current!.grounded = true
      setGrounded(true)
    })
    // pour les essais et le diagnostic
    ;(window as unknown as { __battle3d?: unknown }).__battle3d = { engine, stage }
    return () => {
      dead = true
      live.current = null
      audio.cryFirst = null
      stage.dispose()
      fx.dispose()
      engine.stop()
      scene.canvas.remove()
      leave(scene)
    }
    // un combat = un montage du composant
  }, [on])

  // jamais d'attente sans fin derrière le noir
  useEffect(() => {
    if (!on || ready) return
    const t = setTimeout(() => fail('chargement trop long'), LOAD_LIMIT_MS)
    return () => clearTimeout(t)
  }, [on, ready])

  const sync = useCallback<Battle3d['sync']>((spots, view, doubles, choosing) => {
    const now = live.current
    if (!now) return
    now.stage.doubles = doubles
    now.stage.choosing = choosing
    void now.stage.apply(spots)
    if (!view) return
    // modèles des monstres annoncés par le tour, lus d'avance
    for (const ev of view.events) {
      const look = ev.mon && lookOf(ev.mon)
      if (look) void now.models.load(look)
    }
    // le reste de l'équipe, pendant que le joueur réfléchit : un remplaçant sort sans attendre
    if (choosing && !now.team && view.party.length) {
      now.team = true
      void now.models.preload(view.party.filter((m) => !m.active && !m.fainted).flatMap((m) => lookOf(m) ?? []))
    }
    if (!now.grounded || now.lead) return
    const firsts = [view.foe, view.foe2, view.player, view.player2].flatMap((m) => (m && lookOf(m)) || [])
    const foes = [view.foe, view.foe2].filter((m) => m && lookOf(m)).length
    now.lead = Promise.all(firsts.map((l) => now.models.load(l))).then(async (got) => {
      if (live.current !== now) return
      if (got.some((a) => !a)) return fail(now.models.error ?? 'modèle illisible')
      // les adversaires se voient dès l'ouverture : leur matière refaite d'abord
      const wait = now.dressBy === undefined ? DRESS_MS : Math.max(0, now.dressBy - performance.now())
      await Promise.all(got.slice(0, foes).map((a) => now.stage.engine.dressed(a!, wait)))
      if (live.current !== now) return
      now.stage.engine.covered = false
      setReady(true)
    })
  }, [])

  const event = useCallback<Battle3d['event']>((ev, extra) => live.current?.stage.event(ev, extra) ?? null, [])

  const ball = useCallback<Battle3d['ball']>(async (req, mon, onOut) => {
    const stage = live.current?.stage
    if (!stage) return onOut?.()
    await stage.ball(req, (mon && lookOf(mon)) || null, onOut).catch((e) => console.warn('combat 3D : Ball', e))
  }, [])

  const sparkle = useCallback((pos: number) => void live.current?.stage.sparkle(pos), [])

  const rects = useCallback(() => live.current?.stage.rects() ?? [], [])

  const spot = useCallback<Battle3d['spot']>((pos, el, w, h) => {
    const at = live.current?.stage.onScreen(pos)
    const box = el?.getBoundingClientRect()
    if (!at || !box?.width || !box.height) return null
    const fit = (v: number, max: number): number => Math.max(8, Math.min(max - 8, v))
    return {
      x: fit(((at.x - box.left) / box.width) * w, w),
      y: fit(((at.y - box.top) / box.height) * h, h),
      ground: fit(((at.ground - box.top) / box.height) * h, h)
    }
  }, [])

  return {
    on,
    pending: wanted === null,
    ready,
    sync,
    event,
    ball,
    sparkle,
    rects,
    spot,
    layer: on ? (
      <>
        <div ref={host} className="pointer-events-none absolute inset-0" />
        <div ref={layer} className="pointer-events-none absolute inset-0 overflow-hidden" />
      </>
    ) : null
  }
}
