// Capture à Blanc 2 : joue shared/unysCapture (Ball et particules de la ROM) par-dessus la scène, avec ses sons.
import { useEffect, useRef } from 'react'
import { BALL_SE } from '@shared/ballAnim'
import type { Img } from '@shared/dsImg'
import { ballNumber } from '@shared/balls'
// Blanc 2 n'a d'images que pour les 16 {#Ball}s de la 4e génération et la {#Ball} Rêve (25)
const unysArtBall = (key: string): number => (key === 'dreamball' ? 25 : ballNumber(key) <= 16 && ballNumber(key) > 0 ? ballNumber(key) : 4)
import { unysCapturePlayer, unysCaptureSounds, type UnysCaptureSound } from '@shared/unysCapture'
import { audio } from '../audio'

interface Props {
  ball: string
  shakes: number
  caught: boolean
  foeSrc: string | null
  foeSize?: number
  species?: number
  target: { x: number; y: number }
  groundY: number
  onDone: () => void
  onMon?: (scale: number) => void // combat 3D : taille du monstre sauvage, qui n'est pas dessiné ici
}

const SE: Record<Exclude<UnysCaptureSound, 'cry'>, number> = { throw: BALL_SE.throw, absorb: BALL_SE.absorb, bounce: BALL_SE.bounce[0], shake: BALL_SE.shake, caught: BALL_SE.caught, open: BALL_SE.open }

async function pixels(src: string | null): Promise<Img | null> {
  if (!src) return null
  const img = new Image()
  img.src = src
  await img.decode()
  const c = document.createElement('canvas')
  ;[c.width, c.height] = [img.naturalWidth, img.naturalHeight]
  const g = c.getContext('2d')!
  g.drawImage(img, 0, 0)
  // feuille d'images en colonne : la première seulement
  const side = Math.min(c.width, c.height)
  return { width: side, height: side, rgba: new Uint8Array(g.getImageData(0, 0, side, side).data) }
}

export default function UnysCaptureAnimation(p: Props) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    let alive = true
    let raf = 0
    const fail = (e?: unknown): void => {
      if (e) console.error('capture', e)
      if (alive) p.onDone() // sans les images de la ROM, le combat continue
    }
    void Promise.all([window.api.unysBall(unysArtBall(p.ball)), pixels(p.foeSrc)]).then(([data, mon]) => {
      if (!alive) return
      if (!data) return fail()
      const player = unysCapturePlayer(data, { from: { x: 28, y: 96 }, target: p.target, groundY: p.groundY, mon, monSize: p.foeSize ?? 64 }, p.shakes, p.caught)
      const sounds = unysCaptureSounds(p.shakes, p.caught)
      const t0 = performance.now()
      const tick = (): void => {
        const want = Math.min(player.end, Math.floor(((performance.now() - t0) * 60) / 1000))
        let moved = false
        while (player.frame < want) {
          player.step()
          moved = true
          for (const s of sounds) {
            if (s.frame !== player.frame) continue
            if (s.sound === 'cry') void audio.playCry(p.species ?? 0)
            else void audio.playSe(SE[s.sound])
          }
        }
        if (moved) p.onMon?.(player.monState().scale)
        const g = ref.current?.getContext('2d')
        if (moved && g) {
          const img = player.draw()
          g.putImageData(new ImageData(new Uint8ClampedArray(img.rgba), img.width, img.height), 0, 0)
        }
        if (player.frame >= player.end) p.onDone()
        else raf = requestAnimationFrame(tick)
      }
      tick()
    }, fail)
    return () => {
      alive = false
      cancelAnimationFrame(raf)
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  return <canvas ref={ref} width={256} height={144} className="pointer-events-none absolute inset-0 h-full w-full" style={{ imageRendering: 'pixelated' }} />
}
