import { useEffect, useRef, useState } from 'react'
import { audio } from '../audio'
import BattleScreen from './BattleScreen'
import { isDarkUnlit, isSurfing } from './MapScene'
import UnysTransition from './unysTransition'
import type { UnysEncounterArt } from '@shared/unysTransition'
import { leave, startAhead } from './battle3d/prelude'
import { drawTransition, snapshotMap, transitionWidth } from './transitionDraw'
import MugshotTransition from './MugshotTransition'
import Gen4Encounter from './Gen4Encounter'
import type { G4Transition } from '@shared/gen4Scene'
import { drawRomTransition, type TransitionArt } from './transitionRom'
import type { BattleTransitionInfo, MugshotView } from '@shared/api'
import { GRAY, effectFrames, grayAt, introFrames } from '@shared/transitionFrames'
import { SCREEN_H, SCREEN_W, chooseTransition, effectMs, transitionEnv, type TransitionKind } from '@shared/battleTransition'

type BattleProps = React.ComponentProps<typeof BattleScreen>

// Images de la ROM (PNG base64) prêtes à dessiner.
async function loadArt(art: BattleTransitionInfo['art']): Promise<TransitionArt | null> {
  if (!art) return null
  const pics: TransitionArt['pics'] = {}
  await Promise.all(
    Object.entries(art.pics).map(async ([name, b64]) => {
      const img = new Image()
      img.src = `data:image/png;base64,${b64}`
      await img.decode().then(() => (pics[name] = img)).catch(() => undefined)
    })
  )
  return { meta: art.meta, pics }
}

// Dessine la transition par-dessus la carte (voiles gris, puis l'effet choisi, puis un court écran noir).
const HOLD = 6 // images
function TransitionOverlay({ kind, art, onDone }: { kind: TransitionKind; art: TransitionArt | null; onDone: () => void }) {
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
    const side = Math.random() < 0.5 ? 0 : 1
    const fades = art?.meta.fades ?? 2
    const intro = introFrames(fades)
    const frames = art ? effectFrames(kind, art.meta, W) : Math.round((effectMs(kind) * 60) / 1000)
    const start = performance.now()
    const tick = (): void => {
      if (!alive) return
      const f = Math.floor(((performance.now() - start) * 60) / 1000)
      const e = f - intro
      if (ctx) {
        ctx.clearRect(0, 0, W, SCREEN_H)
        if (e < 0) {
          ctx.fillStyle = `rgba(${GRAY},${GRAY},${GRAY},${grayAt(f, fades)})`
          ctx.fillRect(0, 0, W, SCREEN_H)
        } else if (e >= frames) {
          ctx.fillStyle = '#000'
          ctx.fillRect(0, 0, W, SCREEN_H)
        } else {
          // la carte figée sert de fond : l'effet s'y mélange
          if (snap) ctx.drawImage(snap, 0, 0)
          if (!(art && drawRomTransition({ ctx, snap, art, side }, kind, e))) drawTransition(ctx, kind, e / frames, (e * 1000) / 60, snap)
        }
      }
      if (e >= frames + HOLD) onDone()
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
  const [art, setArt] = useState<TransitionArt | null>(null)
  const [mug, setMug] = useState<MugshotView | null>(null) // Conseil 4 / Champion
  const [platine, setPlatine] = useState<G4Transition | null>(null) // Sinnoh : transition de la DS
  const [unys, setUnys] = useState<UnysEncounterArt | null>(null) // Blanc 2
  // la musique de combat démarre avec la transition (comme le jeu) ; la carte reprend la sienne à la fin du combat
  useEffect(() => {
    void audio.battleMusic(props.trainerId, props.forced?.species)
    const trainer = props.trainerId !== undefined
    let alive = true
    // effet choisi comme le jeu : lieu (grotte, grotte sombre, Surf), type de combat, niveaux comparés
    const env = { darkUnlit: isDarkUnlit(), surfing: isSurfing() }
    void window.api
      .getBattleTransition(props.group, props.index, props.trainerId ?? null, props.forced?.level ?? null, { tile: props.tileBeh, grass: props.onTallGrass, water: props.onWater, species: props.forced?.species })
      .catch(() => null)
      .then(async (info) => {
        const { group, index, onTallGrass, onWater, tileBeh, trainerId } = props
        if (info?.soon) void startAhead({ group, index, onTallGrass, onWater, tileBeh, trainerId, species: props.forced?.species, duel: false }, info.soon, () => alive)
        if (info?.platine) return setPlatine(info.platine)
        if (info?.unys) return setUnys(info.unys)
        setArt(await loadArt(info?.art))
        if (info?.mugshot) setMug(info.mugshot)
        const where = transitionEnv({ ...env, mapType: info?.mapType ?? 0 })
        // capture guidée de Timmy (Émeraude) : transition « découpée » imposée (StartWallyTutorialBattle), quel que soit le lieu
        setKind(props.forced?.wally ? 'sliced' : info?.team ?? chooseTransition(trainer, where, info?.foeLevel ?? 1, info?.playerLevel ?? 1))
      })
    return () => {
      alive = false
      leave()
      void audio.restoreMapMusic(props.group, props.index)
    }
    // une seule fois par combat
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  if (!playing) return <BattleScreen {...props} />
  if (unys) return <UnysTransition art={unys} onDone={() => setPlaying(false)} />
  if (platine) return <Gen4Encounter art={platine.encounter} onDone={() => setPlaying(false)} />
  if (!kind) return null
  if (mug) return <MugshotTransition view={mug} fades={art?.meta.fades ?? 2} onDone={() => setPlaying(false)} />
  return <TransitionOverlay kind={kind} art={art} onDone={() => setPlaying(false)} />
}
