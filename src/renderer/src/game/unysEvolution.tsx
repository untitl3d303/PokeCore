// Évolution à Unys : la scène de la console (unysEvoShow) dessinée sur un canvas, avec ses sons.
import { useEffect, useRef, useState } from 'react'
import type { EvoInfo } from '@shared/evolution'
import type { PendingLearn } from '@shared/moveLearn'
import type { EvoCue } from '@shared/dsEvolution'
import type { Img } from '@shared/dsImg'
import { UnysEvoShow } from '@shared/unysEvoShow'
import { tr } from '@shared/lang/tr'
import { audio, SCENE_BGM, SE } from '../audio'
import { isBackKey } from './controls'
import { isConfirmKey } from './menuNav'
import MoveLearnPanel from './MoveLearnPanel'
import { pixelsOf, useFrames } from './unysFrames'
import { unysStage } from './unysStage'
import type { UnysSkinKit } from './unysKit'

export default function UnysEvolution({ kit, evo, onDone }: { kit: UnysSkinKit; evo: EvoInfo; onDone: (evolved: boolean, message: string) => void }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [frame, setFrame] = useState<(() => (() => Img) | null) | null>(null)
  const [learn, setLearn] = useState<{ pending: PendingLearn; message: string } | null>(null)
  const show = useRef<UnysEvoShow | null>(null)
  const done = useRef(onDone)
  done.current = onDone

  useEffect(() => {
    let alive = true
    let result = { ok: false, message: '' }
    let after: PendingLearn | undefined
    const data = kit.art.more.fx.evolution
    const stage = unysStage(data)
    const sprite = (dex: number): Promise<Img> => window.api.getBattleSprites(dex, evo.shiny).then((s) => pixelsOf(s.front!))
    const apply = (): Promise<Awaited<ReturnType<typeof window.api.evoDo>>> => window.api.evoDo(evo.uid, evo.to, evo.item)
    void Promise.all([sprite(evo.fromDex), sprite(evo.toDex)]).then(
      (mons) => {
        if (!alive) return
        const scene = new UnysEvoShow(
          data.spa,
          data.frames,
          { evolving: tr(`Quoi ? ${evo.fromName} évolue !`, `What? ${evo.fromName} is evolving!`), stopped: tr(`${evo.fromName} n'a pas évolué.`, `${evo.fromName} did not evolve.`) },
          mons as [Img, Img]
        )
        show.current = scene
        let ended = false
        const cue = (c: EvoCue): void => {
          if (c.kind === 'cry') void audio.playCry(c.which ? evo.toDex : evo.fromDex)
          else if (c.kind === 'bgm') void audio.playChain(SCENE_BGM.evolutionIntro, SCENE_BGM.evolution)
          else if (c.kind === 'stopBgm') (audio.stopSong(300), void window.api.evoDecline(evo.uid))
          else if (c.kind === 'fanfare') (audio.stopSong(150), void audio.playSe(SE.evolved))
          else if (c.kind === 'evolve')
            void apply().then((r) => {
              result = { ok: r.ok, message: r.message }
              after = r.learn
              scene.result(r.ok, r.message)
            })
          else if (c.kind === 'end') {
            ended = true
            const message = scene.cancelled ? tr(`${evo.fromName} n'a pas évolué.`, `${evo.fromName} did not evolve.`) : result.message
            if (after) setLearn({ pending: after, message })
            else done.current(result.ok, message)
          }
        }
        setFrame(() => () => {
          if (ended) return null
          scene.step().forEach(cue)
          return () => scene.draw(kit, stage, kit.frame)
        })
      },
      // sprite illisible : l'évolution se fait quand même, sans la scène
      () => void apply().then((r) => done.current(r.ok, r.message))
    )
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [evo])
  useFrames(canvas, frame)

  useEffect(() => {
    if (learn) return
    const key = (e: KeyboardEvent): void => {
      if (!isConfirmKey(e.keyCode) && !isBackKey(e) && e.key.toLowerCase() !== 'b') return
      e.preventDefault()
      e.stopImmediatePropagation()
      if (isBackKey(e) || e.key.toLowerCase() === 'b') show.current?.cancel()
    }
    window.addEventListener('keydown', key, true)
    return () => window.removeEventListener('keydown', key, true)
  }, [learn])

  return (
    <div data-menu-lock className="fixed inset-0 z-[80] flex items-center justify-center bg-black">
      {learn && <MoveLearnPanel uid={learn.pending.uid} only={learn.pending.moves} onDone={(m) => done.current(true, [learn.message, m].filter(Boolean).join(' '))} />}
      <canvas ref={canvas} width={256} height={192} onContextMenu={(e) => (e.preventDefault(), show.current?.cancel())} className="h-full max-h-screen w-full object-contain" style={{ imageRendering: 'pixelated' }} />
    </div>
  )
}
