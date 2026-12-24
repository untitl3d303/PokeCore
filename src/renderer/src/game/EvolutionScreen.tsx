import { useEffect, useState } from 'react'
import type { EvoInfo } from '@shared/evolution'
import { tr } from '@shared/lang/tr'
import { audio, SCENE_BGM, SE } from '../audio'
import { isBackKey } from './controls'
import { isConfirmKey } from './menuNav'
import MoveLearnPanel from './MoveLearnPanel'
import DsEvolutionScreen from './DsEvolutionScreen'
import { useDsSkin } from './dsSkin'
import { MonFrontOnce } from './gbaMonAnimCanvas'
import type { MonAnims } from '@shared/monAnim'
import type { PendingLearn } from '@shared/moveLearn'

interface Props {
  evo: EvoInfo
  onDone: (evolved: boolean, message: string) => void
}

type Phase = 'anim' | 'done' | 'cancelled'

// Écran d'évolution : le sprite alterne entre l'ancienne et la nouvelle forme, de plus en plus vite.
// B (ou Échap) arrête l'évolution ; le monstre pourra évoluer plus tard (menu Équipe / PC).
// Sinnoh en mode « comme la ROM » : la scène de la console ; sinon l'écran ordinaire.
export default function EvolutionScreen(props: Props) {
  const ds = useDsSkin()
  if (ds === undefined) return <div data-menu-lock className="fixed inset-0 z-[80] bg-black" />
  return ds?.menus?.evolution ? <DsEvolutionScreen skin={ds} {...props} /> : <PlainEvolution {...props} />
}

function PlainEvolution({ evo, onDone }: Props) {
  const [from, setFrom] = useState<string | null>(null)
  const [to, setTo] = useState<string | null>(null)
  const [toAnim, setToAnim] = useState<MonAnims | undefined>(undefined) // Émeraude : la nouvelle forme s'anime
  const [showNew, setShowNew] = useState(false)
  const [phase, setPhase] = useState<Phase>('anim')
  const [text, setText] = useState(tr(`Quoi ? ${evo.fromName} évolue !`, `What? ${evo.fromName} is evolving!`))
  const [learn, setLearn] = useState<PendingLearn | null>(null) // attaques de niveau à proposer après l'évolution
  const [learning, setLearning] = useState(false)

  useEffect(() => {
    let alive = true
    void window.api.getBattleSprites(evo.fromDex, evo.shiny).then((s) => alive && setFrom(s.front))
    void window.api.getBattleSprites(evo.toDex, evo.shiny).then((s) => alive && (setTo(s.front), setToAnim(s.anim)))
    return () => {
      alive = false
    }
  }, [evo])

  // musique de la ROM : intro de l'évolution puis sa boucle (263 -> 264) ; la carte reprend la sienne à la fin
  useEffect(() => {
    void audio.playChain(SCENE_BGM.evolutionIntro, SCENE_BGM.evolution)
  }, [])

  // animation : alternance accélérée pendant ~4 s, puis l'évolution est appliquée
  useEffect(() => {
    if (phase !== 'anim') return
    let stopped = false
    let t = 0
    let delay = 500
    let timer: ReturnType<typeof setTimeout>
    const tick = (): void => {
      if (stopped) return
      t += delay
      setShowNew((v) => !v)
      if (t >= 4200) {
        void window.api.evoDo(evo.uid, evo.to, evo.item).then((r) => {
          if (stopped) return
          setShowNew(true)
          audio.stopSong(150)
          // « X a évolué en Y ! » : fanfare de la ROM (259)
          if (r.ok) void audio.playSe(SE.evolved)
          setText(r.message)
          setLearn(r.learn ?? null)
          setPhase(r.ok ? 'done' : 'cancelled')
        })
        return
      }
      delay = Math.max(70, delay * 0.82)
      timer = setTimeout(tick, delay)
    }
    timer = setTimeout(tick, delay)
    return () => {
      stopped = true
      clearTimeout(timer)
    }
  }, [phase, evo])

  useEffect(() => {
    if (learning) return
    const onKey = (e: KeyboardEvent): void => {
      e.preventDefault()
      e.stopPropagation()
      if (phase === 'anim') {
        if (isBackKey(e) || e.key.toLowerCase() === 'b') {
          setPhase('cancelled')
          setShowNew(false)
          audio.stopSong(300)
          setText(tr(`${evo.fromName} n'a pas évolué.`, `${evo.fromName} did not evolve.`))
          void window.api.evoDecline(evo.uid)
        }
      } else if (isConfirmKey(e.keyCode) || isBackKey(e) || e.key.toLowerCase() === 'b') {
        if (phase === 'done' && learn) setLearning(true)
        else onDone(phase === 'done', text)
      }
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [phase, text, evo, onDone, learn, learning])

  const src = showNew ? to : from
  return (
    <div data-menu-lock className="fixed inset-0 z-[80] flex flex-col items-center justify-center gap-6 bg-black/90 text-white">
      {learning && learn && (
        <MoveLearnPanel uid={learn.uid} only={learn.moves} onDone={(m) => onDone(true, [text, m].filter(Boolean).join(' '))} />
      )}
      <div className="flex h-64 w-64 items-center justify-center">
        {phase === 'done' && to ? (
          <MonFrontOnce anim={toAnim} src={to} alt="" className="h-64 w-64" />
        ) : src && (
          <img
            src={src}
            alt=""
            className="h-64 w-64"
            style={{ imageRendering: 'pixelated', filter: phase === 'anim' ? 'brightness(0) invert(1)' : undefined }}
          />
        )}
      </div>
      <p className="max-w-xl text-center text-lg">{text}</p>
      <p className="text-sm text-slate-400">{phase === 'anim' ? tr("B : arrêter l'évolution", 'B: stop the evolution') : tr('Entrée : continuer', 'Enter: continue')}</p>
    </div>
  )
}
