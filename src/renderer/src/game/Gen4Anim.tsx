// Joue une animation de Platine (attaque, effet ou Ball) à 30 étapes par seconde sur une toile 256 x 192,
// agrandie d'un nombre entier : tous les pixels ont la même taille. Sons et fin sont signalés à l'appelant.
import { useEffect, useRef } from 'react'
import { canvas as blank } from '@shared/dsImg'
import { pixelFit } from '@shared/pixelFit'
import { G4Ball, ballBattler, type G4BallData, type G4BallRequest } from '@shared/gen4Effect/ball'
import { composeBall, composeMove, type G4Stage } from '@shared/gen4Effect/compose'
import type { G4Bundle, G4Sound } from '@shared/gen4Effect/types'
import { G4Vm } from '@shared/gen4Effect/vm'
import { drawSystem, stamp } from '@shared/gen4Effect/draw'
import { GL_PAD, takeParticleGl, type Gen4ParticleGl } from './gen4AnimGl'

type Anim = { bundle: G4Bundle } | { ball: G4BallData & { positions: Int32Array }; request: G4BallRequest }

interface Props {
  anim: Anim
  stage: G4Stage
  se: (id: number, pan: number) => void // numéro de bruitage de l'archive son, côté -1..1
  cry: (pos: number) => void
  onDone: () => void
  className?: string
  style?: React.CSSProperties
  fill?: boolean // la toile suit exactement sa boîte (scène qui n'est pas à un agrandissement entier)
  sides?: boolean // écran large : fonds et teintes d'attaque prolongés de chaque côté (colonne du bord étirée)
}

const FRAME = 1000 / 30
const W = 256
const H = 192

export default function Gen4Anim(p: Props): React.JSX.Element {
  const box = useRef<HTMLDivElement>(null)
  const ref = useRef<HTMLCanvasElement>(null)
  const left = useRef<HTMLCanvasElement>(null)
  const right = useRef<HTMLCanvasElement>(null)
  const beside = useRef<HTMLCanvasElement>(null) // la Ball hors des 256 pixels de la console (main du dresseur qui sort)
  const cb = useRef(p)
  cb.current = p
  useEffect(() => {
    const el = ref.current
    const g = el?.getContext('2d')
    const { anim } = cb.current
    const image = blank(W, H)
    const pixels = g ? new ImageData(new Uint8ClampedArray(image.rgba.buffer as ArrayBuffer), W, H) : null
    // la composition écrit dans les mêmes octets que l'image affichée (arrondis identiques)
    const view = { width: W, height: H, rgba: image.rgba }
    let heard = 0
    let gl: Gen4ParticleGl | null = null
    try {
      gl = takeParticleGl()
      gl.canvas.className = 'absolute max-w-none'
      gl.canvas.style.imageRendering = 'pixelated'
      box.current?.appendChild(gl.canvas)
    } catch (e) {
      console.error('particules Platine :', e) // repli : dessin logiciel
    }
    const over = (systems: ReturnType<G4Ball['state']>['particles']): void => {
      if (gl) gl.draw(systems)
      else for (const s of systems) drawSystem(view, s.sys, s.flip)
    }
    let step: () => void
    let paint: () => void
    let done: () => boolean
    let sounds: () => G4Sound[]
    try {
      if ('bundle' in anim) {
        const vm = new G4Vm(anim.bundle)
        step = () => vm.step()
        paint = () => {
          const st = vm.state()
          composeMove(view, st, anim.bundle, cb.current.stage, false)
          over(st.particles)
        }
        done = () => vm.done
        sounds = () => vm.sounds
      } else {
        const ball = new G4Ball(anim.ball, anim.request, anim.ball.positions)
        const battler = ballBattler(anim.request)
        step = () => ball.step()
        paint = () => {
          const st = ball.state()
          composeBall(view, st, anim.ball, cb.current.stage, battler, false)
          over(st.particles)
          const cell = anim.ball.sheet.cells[st.ball.cell]
          const wide = beside.current?.getContext('2d')
          if (!cell || !wide) return
          const out = st.ball.visible && (st.ball.x < cell.width || st.ball.x > W - cell.width)
          if (out) {
            const strip = blank(W + 2 * GL_PAD, H)
            stamp(strip, cell, { x: st.ball.x + GL_PAD, y: st.ball.y + cell.y + cell.height / 2, rot: st.ball.rot })
            wide.putImageData(new ImageData(new Uint8ClampedArray(strip.rgba.buffer as ArrayBuffer), strip.width, H), 0, 0)
          }
          wide.clearRect(out ? GL_PAD : 0, 0, out ? W : W + 2 * GL_PAD, H)
        }
        done = () => ball.done
        sounds = () => ball.state().sounds
      }
    } catch (e) {
      console.error('animation Platine :', e)
      gl?.release()
      cb.current.onDone()
      return
    }
    // colonne du bord, là seulement où elle diffère du décor : ailleurs le vrai décor large reste visible
    const edge = new ImageData(1, H)
    const sides = (): void => {
      const back = cb.current.stage.back.rgba
      for (const [canvas, x] of [[left.current, 0], [right.current, W - 1]] as const) {
        if (!canvas) continue
        for (let y = 0; y < H; y++) {
          const i = (y * W + x) * 4
          const same = !back[i + 3] || (image.rgba[i] === back[i] && image.rgba[i + 1] === back[i + 1] && image.rgba[i + 2] === back[i + 2])
          for (let k = 0; k < 4; k++) edge.data[y * 4 + k] = same ? 0 : image.rgba[i + k]
        }
        canvas.getContext('2d')?.putImageData(edge, 0, 0)
      }
    }
    const play = (): void => {
      // les sons retardés sont rangés après les autres : on les prend dans l'ordre des images
      const due = [...sounds()].sort((a, b) => a.at - b.at)
      const now = frame
      for (; heard < due.length && due[heard].at <= now; heard++) {
        const s = due[heard]
        if (s.cry !== undefined) cb.current.cry(s.cry)
        else cb.current.se(s.id, Math.max(-1, Math.min(1, s.pan / 127)))
      }
    }
    const fit = (): void => {
      const area = box.current?.getBoundingClientRect()
      if (!area || !el) return
      const f = cb.current.fill ? { scale: area.width / W, x: 0, y: 0 } : pixelFit(area, window.devicePixelRatio || 1, W, H)
      for (const [c, pad] of [[el, 0], [gl?.canvas, GL_PAD], [beside.current, GL_PAD]] as const) {
        if (c) Object.assign(c.style, { width: `${(W + 2 * pad) * f.scale}px`, height: `${H * f.scale}px`, left: `${f.x - pad * f.scale}px`, top: `${f.y}px` })
      }
    }
    const observer = new ResizeObserver(fit)
    if (box.current) observer.observe(box.current)
    fit()
    let raf = 0
    let frame = 0
    let last = performance.now()
    let acc = FRAME
    // un défaut en cours de route ne fige pas le combat
    const tick = (now: number): void => {
      try {
        advance(now)
      } catch (e) {
        console.error('animation Platine :', e)
        cb.current.onDone()
      }
    }
    const advance = (now: number): void => {
      acc = Math.min(acc + now - last, FRAME * 3)
      last = now
      let stepped = false
      while (acc >= FRAME && !done()) {
        acc -= FRAME
        step()
        frame++
        play()
        stepped = true
      }
      if (done()) return cb.current.onDone()
      if (stepped && g && pixels) {
        paint()
        g.putImageData(pixels, 0, 0)
        sides()
      }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(raf)
      observer.disconnect()
      gl?.release()
    }
  }, [])
  return (
    <div ref={box} className={p.className ?? 'pointer-events-none absolute inset-0'} style={p.style}>
      <canvas ref={ref} width={W} height={H} className="absolute" style={{ imageRendering: 'pixelated' }} />
      {p.sides && (
        <>
          {'ball' in p.anim && <canvas ref={beside} width={W + 2 * GL_PAD} height={H} className="absolute max-w-none" style={{ imageRendering: 'pixelated' }} />}
          <canvas ref={left} width={1} height={H} className="absolute top-0 h-full" style={{ right: '100%', width: '50vw' }} />
          <canvas ref={right} width={1} height={H} className="absolute top-0 h-full" style={{ left: '100%', width: '50vw' }} />
        </>
      )}
    </div>
  )
}
