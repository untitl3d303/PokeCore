import { useEffect, useRef, useState } from 'react'
import { audio } from '../audio'
import BattleScreen from './BattleScreen'
import { isDarkUnlit, isSurfing } from './MapScene'
import { drawTransition, snapshotMap, transitionWidth } from './transitionDraw'
import MugshotTransition from './MugshotTransition'
import type { MugshotView } from '@shared/api'
import { SCREEN_H, SCREEN_W, chooseTransition, transitionEnv, transitionPhase, type TransitionKind } from '@shared/battleTransition'

type BattleProps = React.ComponentProps<typeof BattleScreen>

// Dessine la transition par-dessus la carte (éclairs blancs puis l'effet choisi).
function TransitionOverlay({ kind, onDone }: { kind: TransitionKind; onDone: () => void }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    let alive = true
    let raf = 0
    const cv = ref.current
    // largeur du dessin à la proportion de la fenêtre (16/9...), hauteur 160 : remplit tout l'écran
    const W = cv ? transitionWidth(cv.clientWidth, cv.clientHeight) : SCREEN_W
    if (cv) cv.width = W
    const ctx = cv?.getContext('2d')
    const snap = snapshotMap(W) // image de la carte, prise une fois au début
    const start = performance.now()
    const tick = (): void => {
      if (!alive) return
      const ms = performance.now() - start
      const f = transitionPhase(kind, ms)
      if (ctx) {
        ctx.clearRect(0, 0, W, SCREEN_H)
        if (f.t > 0) drawTransition(ctx, kind, f.t, ms, snap)
        if (f.flash > 0) {
          ctx.fillStyle = `rgba(255,255,255,${f.flash})`
          ctx.fillRect(0, 0, W, SCREEN_H)
        }
      }
      if (f.done) onDone()
      else raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => {
      alive = false
      cancelAnimationFrame(raf)
    }
    // jouée une seule fois, à la création du composant
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  return (
    <canvas
      ref={ref}
      width={SCREEN_W}
      height={SCREEN_H}
      className="pointer-events-none absolute inset-0 z-40 h-full w-full"
      style={{ imageRendering: 'pixelated' }}
    />
  )
}

// Point d'entrée d'un combat : la transition passe sur la carte, puis l'écran de combat apparaît.
// (Le combat ne démarre qu'après la transition, pour que l'entrée des monstres ne soit pas jouée sous l'écran noir.)
export default function BattleTransition(props: BattleProps) {
  const [playing, setPlaying] = useState(true)
  const [kind, setKind] = useState<TransitionKind | null>(null)
  const [mug, setMug] = useState<MugshotView | null>(null) // Conseil 4 / Champion
  // la musique de combat démarre avec la transition (comme le jeu) ; la carte reprend la sienne à la fin du combat
  useEffect(() => {
    void audio.battleMusic(props.trainerId, props.forced?.species)
    const trainer = props.trainerId !== undefined
    // effet choisi comme le jeu : lieu (grotte, grotte sombre, Surf), type de combat, niveaux comparés
    const env = { darkUnlit: isDarkUnlit(), surfing: isSurfing() }
    void window.api
      .getBattleTransition(props.group, props.index, props.trainerId ?? null, props.forced?.level ?? null)
      .catch(() => null)
      .then((info) => {
        if (info?.mugshot) setMug(info.mugshot)
        const where = transitionEnv({ ...env, mapType: info?.mapType ?? 0 })
        // capture guidée de Timmy (Émeraude) : transition « découpée » imposée (StartWallyTutorialBattle), quel que soit le lieu
        setKind(props.forced?.wally ? 'sliced' : chooseTransition(trainer, where, info?.foeLevel ?? 1, info?.playerLevel ?? 1))
      })
    return () => void audio.restoreMapMusic(props.group, props.index)
    // une seule fois par combat
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  if (!playing) return <BattleScreen {...props} />
  if (!kind) return null
  if (mug) return <MugshotTransition view={mug} onDone={() => setPlaying(false)} />
  return <TransitionOverlay kind={kind} onDone={() => setPlaying(false)} />
}
