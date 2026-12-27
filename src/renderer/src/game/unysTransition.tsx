// Transition de combat de Blanc 2 : la carte est capturée, deux éclairs, puis selon ce que le jeu choisirait : un modèle
// de la ROM l'emporte, la capture est découpée, ou une séquence 3D (portraits, noms, particules) passe par-dessus.
import { useEffect, useRef, useState } from 'react'
import type { DemoUnit } from '@shared/unysDemo'
import type { CutinData } from '@shared/unysCutin'
import { UNYS_FLASHES, unysTransitionDemo, unysTransitionWhite, type UnysEncounterArt } from '@shared/unysTransition'
import { unysWipe } from '@shared/unysWipes'
import { parseAnim } from '@shared/ds3d/anim'
import { snapshotMap } from './transitionDraw'
import { UnysDemoGl } from './unysDemoGl'
import { UnysCutinGl } from './unysCutinGl'

/** La capture de l'écran dans le haut d'une texture de 256x256, comme le jeu. */
function screen(): Uint8Array {
  const c = document.createElement('canvas')
  c.width = c.height = 256
  const g = c.getContext('2d')!
  g.fillStyle = '#000'
  g.fillRect(0, 0, 256, 256)
  const snap = snapshotMap(256)
  if (snap) {
    const w = Math.min(snap.width, (snap.height * 4) / 3)
    g.drawImage(snap, (snap.width - w) / 2, 0, w, snap.height, 0, 0, 256, 192)
  }
  return new Uint8Array(g.getImageData(0, 0, 256, 256).data)
}

/** Ce qui suit les éclairs : sa durée en images (30 par seconde), son dessin et sa blancheur. */
interface Play {
  frames: number
  draw: (f: number) => void
  white: (f: number) => number
  dispose: () => void
}

const CUTIN_FADE = 16

function modelPlay(canvas: HTMLCanvasElement, unit: DemoUnit, shot: Uint8Array): Play {
  const frames = parseAnim(unit.anims[0])?.frames ?? 30
  const gl = new UnysDemoGl(canvas, unysTransitionDemo(unit, shot, frames))
  return { frames, draw: (f) => gl.draw(f), white: (f) => unysTransitionWhite(f + UNYS_FLASHES, frames), dispose: () => gl.dispose() }
}

/** La découpe est dessinée dans une image de 256x192. */
function wipePlay(canvas: HTMLCanvasElement, effect: number, shot: Uint8Array): Play {
  canvas.width = 256
  canvas.height = 192
  const g = canvas.getContext('2d')!
  const img = g.createImageData(256, 192)
  const wipe = unysWipe(effect, new Uint8ClampedArray(shot.subarray(0, 256 * 192 * 4)))
  return {
    frames: wipe.frames,
    draw: (f) => {
      wipe.draw(f, img.data)
      g.putImageData(img, 0, 0)
    },
    white: () => 0,
    dispose: () => undefined
  }
}

/** La séquence 3D, sur la capture (assombrie de moitié si la fiche le dit), puis le blanc. */
function cutinPlay(canvas: HTMLCanvasElement, data: CutinData): Play {
  const gl = new UnysCutinGl(canvas, data)
  const frames = gl.length + CUTIN_FADE
  return { frames, draw: (f) => gl.draw(Math.floor(f)), white: (f) => Math.max(0, (f - gl.length) / CUTIN_FADE, 1 - f / CUTIN_FADE), dispose: () => gl.dispose() }
}

export default function UnysTransition({ art, onDone }: { art: UnysEncounterArt; onDone: () => void }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const back = useRef<HTMLCanvasElement>(null)
  const [white, setWhite] = useState(0)
  const [started, setStarted] = useState(false)
  useEffect(() => {
    let raf = 0
    let play: Play | null = null
    try {
      const shot = screen()
      if ('cutin' in art) {
        const g = back.current!.getContext('2d')!
        g.putImageData(new ImageData(new Uint8ClampedArray(shot.subarray(0, 256 * 192 * 4)), 256, 192), 0, 0)
        if (art.cutin.dim) {
          g.fillStyle = 'rgba(0,0,0,.5)'
          g.fillRect(0, 0, 256, 192)
        }
      }
      const canvas = ref.current!
      play = 'model' in art ? modelPlay(canvas, art.model, shot) : 'wipe' in art ? wipePlay(canvas, art.wipe, shot) : cutinPlay(canvas, art.cutin)
      const t0 = performance.now()
      const tick = (): void => {
        const t = ((performance.now() - t0) * 30) / 1000
        if (t >= UNYS_FLASHES + play!.frames) return onDone()
        if (t >= UNYS_FLASHES) {
          setStarted(true)
          play!.draw(t - UNYS_FLASHES)
          setWhite(play!.white(t - UNYS_FLASHES))
        } else setWhite(unysTransitionWhite(t, play!.frames))
        raf = requestAnimationFrame(tick)
      }
      tick()
    } catch (e) {
      console.error('transition', e)
      onDone() // sans 3D : le combat commence
    }
    return () => {
      cancelAnimationFrame(raf)
      play?.dispose()
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const layer = 'absolute h-full w-full object-contain'
  return (
    <div data-menu-lock className="fixed inset-0 z-50 flex items-center justify-center" style={{ background: started ? '#000' : 'transparent' }}>
      <canvas ref={back} width={256} height={192} className={layer} style={{ visibility: started && 'cutin' in art ? 'visible' : 'hidden', imageRendering: 'pixelated' }} />
      <canvas ref={ref} width={1024} height={768} className={layer} style={{ visibility: started ? 'visible' : 'hidden', imageRendering: 'pixelated' }} />
      <div className="absolute inset-0 bg-white" style={{ opacity: white }} />
    </div>
  )
}
