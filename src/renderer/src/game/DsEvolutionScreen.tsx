import { useEffect, useRef, useState } from 'react'
import type { Img } from '@shared/dsImg'
import { EvolutionShow, type EvoCue } from '@shared/dsEvolution'
import type { EvoInfo } from '@shared/evolution'
import { tr } from '@shared/lang/tr'
import type { PendingLearn } from '@shared/moveLearn'
import { audio, SCENE_BGM } from '../audio'
import { isBackKey } from './controls'
import { isConfirmKey } from './menuNav'
import MoveLearnPanel from './MoveLearnPanel'
import type { DsSkin } from './dsSkin'

// Évolution « comme la ROM » : la scène de la console en plein écran, agrandie par pixels entiers.
// Rien n'attend l'autre joueur, et tout avance seul (seul le choix d'attaque demande une réponse).
const FRAME = 1000 / 30

async function frameOf(dex: number, shiny: boolean): Promise<Img> {
  const sprites = await window.api.getBattleSprites(dex, shiny, { scene: true })
  const el = new Image()
  el.src = sprites.gen4?.front.frames[0] ?? sprites.front ?? ''
  await el.decode()
  const c = document.createElement('canvas')
  c.width = el.width
  c.height = el.height
  const g = c.getContext('2d', { willReadFrequently: true })!
  g.drawImage(el, 0, 0)
  return { width: c.width, height: c.height, rgba: new Uint8Array(g.getImageData(0, 0, c.width, c.height).data.buffer) }
}

export default function DsEvolutionScreen({ skin, evo, onDone }: { skin: DsSkin; evo: EvoInfo; onDone: (evolved: boolean, message: string) => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const show = useRef<EvolutionShow | null>(null)
  const [learn, setLearn] = useState<{ pending: PendingLearn; message: string } | null>(null)
  const done = useRef(onDone)
  done.current = onDone

  useEffect(() => {
    const data = skin.menus!.evolution!
    let alive = true
    let raf = 0
    let result = { ok: false, message: '' }
    let learnAfter: PendingLearn | undefined
    const cue = (c: EvoCue, evolution: EvolutionShow): void => {
      if (c.kind === 'cry') void audio.playCry(c.which ? evo.toDex : evo.fromDex)
      else if (c.kind === 'se') void audio.playSe(c.id)
      else if (c.kind === 'bgm') void audio.playChain(SCENE_BGM.evolutionIntro, SCENE_BGM.evolution)
      else if (c.kind === 'stopBgm') audio.stopSong(0)
      else if (c.kind === 'fanfare') (audio.stopSong(150), void audio.fanfare(259))
      else if (c.kind === 'evolve')
        void window.api.evoDo(evo.uid, evo.to, evo.item).then((r) => {
          result = { ok: r.ok, message: r.message }
          learnAfter = r.learn
          evolution.result(r.ok, r.message)
        })
      else {
        const message = evolution.cancelled ? '' : result.message
        if (learnAfter) setLearn({ pending: learnAfter, message })
        else done.current(result.ok, message || tr(`${evo.fromName} n’évolue plus.`, `${evo.fromName} stopped evolving.`))
      }
    }
    void Promise.all([frameOf(evo.fromDex, evo.shiny), frameOf(evo.toDex, evo.shiny)]).then(
      (mons) => {
        if (!alive) return
        const spa = Uint8Array.from(atob(data.spa), (ch) => ch.charCodeAt(0))
        const evolution = new EvolutionShow(spa, data.texts, evo.fromName, evo.toName, mons)
        show.current = evolution
        const g = canvasRef.current!.getContext('2d')!
        const pixels = g.createImageData(256, 192)
        let last = performance.now()
        let acc = FRAME
        let ended = false
        const tick = (now: number): void => {
          acc = Math.min(acc + now - last, FRAME * 3)
          last = now
          let moved = false
          while (acc >= FRAME && !ended) {
            acc -= FRAME
            for (const c of evolution.step()) {
              cue(c, evolution)
              if (c.kind === 'end') ended = true
            }
            moved = true
          }
          if (moved) {
            pixels.data.set(evolution.draw(skin, data.bg).rgba)
            g.putImageData(pixels, 0, 0)
          }
          if (!ended) raf = requestAnimationFrame(tick)
        }
        raf = requestAnimationFrame(tick)
      },
      // image illisible : l'évolution se fait quand même, sans la scène
      () => void window.api.evoDo(evo.uid, evo.to, evo.item).then((r) => done.current(r.ok, r.message))
    )
    return () => {
      alive = false
      cancelAnimationFrame(raf)
      show.current = null
    }
  }, [evo, skin])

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
    <div data-menu-lock className="fixed inset-0 z-[80] flex flex-col items-center justify-center bg-black">
      <canvas ref={canvasRef} width={256} height={192} style={{ width: 'min(100vw, 133.333vh)', imageRendering: 'pixelated' }} />
      {!learn && (
        <button type="button" className="absolute bottom-2 right-3 text-sm text-slate-400" onClick={() => show.current?.cancel()}>
          {tr('Retour : arrêter', 'Back: stop')}
        </button>
      )}
      {learn && (
        <MoveLearnPanel uid={learn.pending.uid} only={learn.pending.moves} onDone={(m) => done.current(true, [learn.message, m].filter(Boolean).join(' '))} />
      )}
    </div>
  )
}
