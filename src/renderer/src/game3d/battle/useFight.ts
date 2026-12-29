// Vie d'un combat : moteur 3D, terrain, modèles, file d'événements et échanges avec les règles.
import { useCallback, useEffect, useRef, useState } from 'react'
import type { Start7, Update7 } from '@shared/battle7Ipc'
import type { Event7, Request7, Side7, SlotChoice7 } from '@shared/battle7Types'
import { tr } from '@shared/lang/tr'
import { Scene3DEngine } from '../engine'
import type { Quality } from '../types'
import { Models, type Look } from './assets'
import { Director } from './director'
import { Field } from './field'
import { RomFx } from './romFx'
import { sound } from './sound'
import { emptyView, type FieldView } from './view'

export interface FightConfig {
  start: Start7
  quality: Quality
  /** numéro de terrain ; null : aucun */
  stage: number | null
  speed: 1 | 2
}

export interface Fight {
  view: FieldView
  message: string
  request: Request7 | null
  playing: boolean
  /** texte de chargement, '' quand tout est prêt */
  loading: string
  error: string | null
  result: { winner: Side7 | null } | null
  speed: 1 | 2
  setSpeed(s: 1 | 2): void
  skip(): void
  choose(choice: SlotChoice7[] | 'forfeit' | 'run'): void
}

export function useFight(config: FightConfig, canvas: React.RefObject<HTMLCanvasElement | null>, layer: React.RefObject<HTMLDivElement | null>): Fight {
  const [view, setView] = useState<FieldView>(emptyView)
  const [message, setMessage] = useState('')
  const [request, setRequest] = useState<Request7 | null>(null)
  const [playing, setPlaying] = useState(true)
  const [loading, setLoading] = useState(() => tr('Préparation du combat…', 'Setting up the battle…'))
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<{ winner: Side7 | null } | null>(null)
  const [speed, setSpeed] = useState<1 | 2>(config.speed)
  const live = useRef<{ director: Director; field: Field; fx: RomFx; id: string; over: boolean; apply(u: Update7): Promise<void> } | null>(null)

  useEffect(() => {
    let dead = false
    const engine = new Scene3DEngine(canvas.current!, { quality: config.quality })
    engine.start()
    sound.music(true)
    const models = new Models((assets) => engine.prepare(assets))
    const fx = new RomFx()
    const field = new Field(engine, layer.current!, models, fx, config.start.mode, { message: setMessage, show: setView })
    const director = new Director(field)
    // pour les essais et le diagnostic
    ;(window as unknown as { __fight?: unknown }).__fight = { engine, director, field }

    const apply = async (u: Update7): Promise<void> => {
      const current = live.current!
      current.over = u.over
      setRequest(null)
      setPlaying(true)
      field.choosing = false
      await director.play(u.events)
      if (dead) return
      setPlaying(false)
      if (u.over) {
        sound.music(false)
        setResult({ winner: u.winner })
      } else {
        setRequest(u.request)
        field.choosing = true
        setMessage('')
        const moves = u.request?.slots.flatMap((s) => s.moves.map((m) => m.num)) ?? []
        void fx.warmEffects(engine, moves)
      }
    }
    live.current = { director, field, fx, id: '', over: false, apply }

    const begin = async (): Promise<void> => {
      if (config.stage !== null) {
        const stage = await window.api.battle7.stage(config.stage)
        if (dead) return
        if (stage.ok) engine.setStage(stage.data)
      }
      const reply = await window.api.battle7.start(config.start)
      if (dead) return reply.ok ? void window.api.battle7.quit(reply.update.id) : undefined
      if (!reply.ok) return setError(reply.error)
      live.current!.id = reply.update.id
      // les premiers au combat d'abord, puis le reste des deux équipes en tâche de fond
      const start = reply.update.events.find((e): e is Extract<Event7, { type: 'start' }> => e.type === 'start')
      const leads = reply.update.events.filter((e): e is Extract<Event7, { type: 'enter' }> => e.type === 'enter').map((e) => e.mon as Look)
      await models.preload(leads, (n, total) => setLoading(tr(`Lecture des modèles : ${n} / ${total}`, `Reading models: ${n} / ${total}`)))
      if (dead) return
      if (models.error) setError(models.error)
      setLoading('')
      const all = start ? [...start.teams.p1, ...start.teams.p2] : []
      void models.preload(all).then(async () => {
        // les Méga possibles, pour que la transformation ne fasse pas attendre
        const megas: number[] = []
        for (const m of all) {
          const to = m.item && !dead ? await window.api.battle7.megaForm(m.species, m.item.id) : null
          if (to && !dead) {
            await models.load({ species: to, shiny: m.shiny, gender: m.gender })
            const number = await window.api.battle7.megaEffect(to)
            if (number) megas.push(number)
          }
        }
        // les séquences des deux équipes, préparées pendant qu'on joue l'entrée et qu'on choisit
        if (!dead) void fx.warmEffects(engine, [...megas, ...(reply.update.moves ?? [])])
      })
      await apply(reply.update)
    }
    void begin().catch((e: unknown) => setError(String(e)))

    return () => {
      dead = true
      const current = live.current
      if (current?.id && !current.over) void window.api.battle7.quit(current.id)
      sound.music(false)
      director.dispose()
      field.dispose()
      models.dispose()
      fx.dispose()
      engine.dispose()
    }
    // un combat = un montage du composant
  }, [])

  useEffect(() => {
    const current = live.current
    if (!current) return
    current.director.speed = speed
    current.field.speed = speed
  }, [speed])

  const skip = useCallback(() => live.current?.director.skip(), [])

  const choose = useCallback((choice: SlotChoice7[] | 'forfeit' | 'run') => {
    const current = live.current
    if (!current?.id) return
    const asked = request
    setRequest(null)
    setError(null)
    void window.api.battle7.choose(current.id, choice).then((reply) => {
      if (reply.ok) void current.apply(reply.update)
      else {
        setError(reply.error)
        setRequest(asked ? { ...asked } : null)
      }
    })
  }, [request])

  return { view, message, request, playing, loading, error, result, speed, setSpeed, skip, choose }
}
