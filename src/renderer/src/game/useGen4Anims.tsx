import { useCallback, useEffect, useRef, useState } from 'react'
import { canvas as blank, type Img } from '@shared/dsImg'
import { g4BallItem, g4Common, g4Weather, G4_FX } from '@shared/gen4Common'
import { ballBattler, type G4BallRequest } from '@shared/gen4Effect/ball'
import type { G4Stage } from '@shared/gen4Effect/compose'
import { G4_SCENE, G4_SHADOW_DROP, type G4SceneData } from '@shared/gen4Scene'
import type { BattleEvent } from '@shared/battle'
import { audio } from '../audio'
import Gen4Anim from './Gen4Anim'
import type { BattleStyle } from '@shared/battleStyle'
import { playG4StyleSe } from './battleStyleLook'

// Animations de Platine sur la scène de Sinnoh (attaques, effets, Balls) : une attaque ou un effet redessine toute
// la scène (décor et créatures) ; une Ball n'ajoute que sa créature, les dresseurs restent visibles dessous.

/** Créature d'une place, au sens de la machine : 0 joueur, 1 adversaire, 2 et 3 leurs seconds en double. */
export interface G4Actor {
  image: string | null // cadre 80 x 80
  shadow: { src: string; dx: number } | null
  at: { x: number; y: number }
  dy: number
  dex: number | undefined
  doll?: boolean // son leurre est à sa place
  shown: boolean
  /** Image et place relues : au lancer d'une Ball, l'écran n'a pas encore forcément celles du nouveau monstre. */
  fresh: () => Promise<{ image: string | null; at: { x: number; y: number } } | null>
}

export interface G4Live {
  scene: G4SceneData | null
  actors: G4Actor[]
  doubles: boolean
  /** ROM d'un autre jeu que celui joué : animations et bruitages viennent d'elle. */
  style?: BattleStyle
}

type Anim = React.ComponentProps<typeof Gen4Anim>['anim']
interface Running {
  key: number
  anim: Anim
  stage: G4Stage
  done: () => void
}

const SAFETY_MS = 20000 // une animation ne bloque jamais le combat
const images = new Map<string, Promise<Img | null>>()

function read(src: string): Promise<Img | null> {
  let hit = images.get(src)
  if (!hit) {
    const el = new Image()
    el.src = src
    hit = el
      .decode()
      .then(() => {
        const c = document.createElement('canvas')
        c.width = el.width
        c.height = el.height
        const g = c.getContext('2d')!
        g.drawImage(el, 0, 0)
        return { width: el.width, height: el.height, rgba: new Uint8Array(g.getImageData(0, 0, el.width, el.height).data.buffer) } as Img
      })
      .catch(() => null)
    images.set(src, hit)
    if (images.size > 48) images.delete(images.keys().next().value!)
  }
  return hit
}

// Décor, plateformes et ombres en une image de 256 x 192.
async function backdrop(scene: G4SceneData, actors: G4Actor[]): Promise<Img> {
  const c = document.createElement('canvas')
  c.width = 256
  c.height = 192
  const g = c.getContext('2d')!
  const draw = async (src: string, x: number, y: number): Promise<void> => {
    const el = new Image()
    el.src = src
    await el.decode().then(() => g.drawImage(el, Math.round(x), Math.round(y))).catch(() => undefined)
  }
  await draw(scene.bg, 0, 0)
  for (const p of [scene.platforms.enemy, scene.platforms.player]) await draw(p.src, p.x, p.y)
  for (const a of actors) if (a.shown && a.shadow) await draw(a.shadow.src, a.at.x + a.shadow.dx - 32, a.at.y - a.dy + G4_SHADOW_DROP - 8)
  return { width: 256, height: 192, rgba: new Uint8Array(g.getImageData(0, 0, 256, 192).data.buffer) } as Img
}

/** `only` : une seule créature sur fond transparent (Ball, étoiles) ; sinon la scène entière. */
async function stageOf(live: G4Live, only: number | null): Promise<G4Stage | null> {
  if (!live.scene) return null
  const actors = await Promise.all(live.actors.map(async (a, i) => (i === only ? { ...a, ...(await a.fresh().catch(() => null)) } : a)))
  const wanted = actors.map((a, i) => (only === null ? a.shown : i === only))
  const mons = await Promise.all(actors.map((a, i) => (wanted[i] && a.image ? read(a.image) : null)))
  return { back: only === null ? await backdrop(live.scene, actors) : blank(256, 192), mons, places: actors.map((a) => a.at) }
}

export function useGen4Anims(liveRef: React.RefObject<G4Live>) {
  const [running, setRunning] = useState<Running[]>([])
  const seq = useRef(0)
  const weather = useRef(0)
  const alive = useRef(true)
  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
    }
  }, [])

  // charge puis joue ; la promesse aboutit toujours (échec de chargement, animation absente, délai dépassé)
  const run = useCallback(
    (load: () => Promise<Anim | null>, only: number | null, onStart?: () => void, alt?: string): Promise<void> =>
      new Promise<void>((resolve) => {
        let key = 0
        let over = false
        const done = (): void => {
          if (over) return
          over = true
          clearTimeout(timer)
          setRunning((list) => list.filter((r) => r.key !== key))
          resolve()
        }
        const timer = setTimeout(done, SAFETY_MS)
        void (async () => {
          const anim = await load()
          const stage = anim && liveRef.current ? await stageOf(liveRef.current, only) : null
          if (!anim || !stage || !alive.current || over) return done()
          key = ++seq.current
          if (alt) stage.alt = await read(alt)
          onStart?.()
          setRunning((list) => [...list, { key, anim, stage, done }])
        })().catch((e) => {
          console.error('animation Platine :', e)
          done()
        })
      }),
    [liveRef]
  )

  /** Attaque ou effet général d'un événement du combat. `turn` : second temps d'une attaque en deux tours. */
  const play = useCallback(
    (ev: BattleEvent, extra: { status?: boolean; ds?: number } | undefined, turn = 0, alt?: string): Promise<void> | null => {
      const live = liveRef.current
      if (!live?.scene) return null
      const attacker = ev.side + (live.doubles && ev.slot ? 2 : 0)
      const request = (move: number, common: boolean, defender: number) => ({
        move, common, attacker, defender, doubles: live.doubles, weather: weather.current, effectChance: turn, magnitude: ev.magnitude
      })
      const load = (req: ReturnType<typeof request>) => async (): Promise<Anim | null> => {
        const bundle = await window.api.getPlatineAnim({ ...req, style: liveRef.current?.style })
        return bundle && { bundle }
      }
      if (extra) {
        weather.current = g4Weather(extra.ds) ?? weather.current
        const move = g4Common(extra.ds, weather.current)
        if (move === null) return null
        // Vampigraine : la graine va vers le lanceur
        const target = ev.targetSide !== undefined ? ev.targetSide + (live.doubles && ev.targetSlot ? 2 : 0) : attacker
        return run(load(request(move, true, target)), null)
      }
      if (!ev.moveNum) return null
      const foe = ev.targetSide ?? (ev.side === 0 ? 1 : 0)
      const defender = foe + (live.doubles && ev.targetSide !== undefined && ev.targetSlot ? 2 : 0)
      return run(load(request(ev.moveNum, false, defender)), null, undefined, alt)
    },
    [liveRef, run]
  )

  /** Effet sur une seule créature, par-dessus la scène (étoiles Shiny, soin). */
  const effect = useCallback(
    (kind: keyof typeof G4_FX, battler: number): Promise<void> =>
      run(async () => {
        const req = { move: G4_FX[kind], common: true, attacker: battler, defender: battler, doubles: liveRef.current?.doubles ?? false }
        const bundle = await window.api.getPlatineAnim({ ...req, style: liveRef.current?.style })
        return bundle && { bundle }
      }, battler),
    [liveRef, run]
  )

  const ball = useCallback(
    (item: string, request: G4BallRequest, onStart?: () => void): Promise<void> =>
      run(async () => {
        const data = await window.api.getPlatineBall(g4BallItem(item), liveRef.current?.style)
        const seals = request.kind === 'send' ? request.seals : undefined
        const puffs = seals?.length ? await window.api.sinnohSeals({ kind: 'effect', seals }).catch(() => null) : null // illisible : envoi ordinaire
        return data && { ball: puffs ? { ...data, puffs } : data, request }
      }, ballBattler(request), onStart),
    [run]
  )

  const se = useCallback((id: number, pan: number) => {
    const style = liveRef.current?.style
    if (style) playG4StyleSe(style, id, pan)
    else void audio.playSe(id, pan)
  }, [liveRef])
  const cry = useCallback(
    (pos: number) => {
      const dex = liveRef.current?.actors[pos]?.dex
      if (dex) void audio.playCry(dex, { pan: pos & 1 ? 0.75 : -0.75 })
    },
    [liveRef]
  )

  // la toile de 256 x 192 déborde sous la scène (152 lignes) : la bande de texte la recouvre
  const layer = running.map((r) => (
    <Gen4Anim key={r.key} fill sides anim={r.anim} stage={r.stage} se={se} cry={cry} onDone={r.done} className="pointer-events-none absolute left-0 top-0 w-full" style={{ height: `${(192 / G4_SCENE.h) * 100}%` }} />
  ))
  return { play, effect, ball, layer }
}
