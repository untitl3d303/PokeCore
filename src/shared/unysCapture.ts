// Lancer de Ball de Blanc 2, image par image (60 par seconde), dans la scène de 256x144 : la Ball vole, le monstre
// blanchit et rentre, la Ball tombe et rebondit, secoue, puis garde le monstre (étoiles) ou s'ouvre.
import { drawParticles, type Quad } from './dsEffect/particleDraw'
import { ParticleSystem } from './dsEffect/particles'
import { parseSpa, type Spa } from './dsEffect/spa'
import { blit, canvas, type Img } from './dsImg'
import type { Placed } from './unysMenus'

export type UnysSpaName = 'fly' | 'trap' | 'glow' | 'flash' | 'burst' | 'stars'
export interface UnysBallData<I> {
  poses: I[]
  sequences: { pose: number; frames: number }[][] // 0 repos, 1 à 3 secousses, 4 tourne en tombant
  spas: Record<UnysSpaName, Uint8Array>
}

/** Numéro de Ball du jeu pour les noms de l'application ; inconnue : la Ball ordinaire. */
export const UNYS_BALL_NUM: Record<string, number> = {
  masterball: 1, ultraball: 2, greatball: 3, pokeball: 4, safariball: 5, netball: 6, diveball: 7, nestball: 8, repeatball: 9,
  timerball: 10, luxuryball: 11, premierball: 12, duskball: 13, healball: 14, quickball: 15, cherishball: 16, dreamball: 25
}

export type UnysCaptureSound = 'throw' | 'absorb' | 'bounce' | 'shake' | 'caught' | 'open' | 'cry'

const FLIGHT = 40
const SHRINK = 20
const BALL_IN = FLIGHT + SHRINK + 20 // la Ball se referme à la place du monstre
const DROP = 40 // points de chute
const BOUNCE_AT = BALL_IN + 4 + 12
/** Rebonds : déplacement total et durée, puis durée d'attente, comme le script du jeu. */
const HOPS: readonly [number, number][] = [[-8, 4], [-2, 3], [2, 3], [8, 4], [-3, 1], [-1, 1], [1, 1], [3, 1]]
const SHAKE_AT = BOUNCE_AT + 4 + 3 + 3 + 2 + 4 + 40
const SHAKE_LEN = [65, 70, 75]

export interface UnysCaptureTimes { shakes: number; verdict: number; end: number }

export function unysCaptureTimes(shakes: number, caught: boolean): UnysCaptureTimes {
  // le script : aucune secousse, une seule, ou les trois
  const n = caught ? 3 : shakes <= 0 ? 0 : shakes === 1 ? 1 : 3
  const verdict = SHAKE_AT + SHAKE_LEN.slice(0, n).reduce((a, b) => a + b, 0)
  return { shakes: n, verdict, end: verdict + (caught ? 90 : 21 + 60) }
}

export function unysCaptureSounds(shakes: number, caught: boolean): { frame: number; sound: UnysCaptureSound }[] {
  const t = unysCaptureTimes(shakes, caught)
  const out: { frame: number; sound: UnysCaptureSound }[] = [
    { frame: 0, sound: 'throw' },
    { frame: FLIGHT, sound: 'absorb' },
    { frame: BOUNCE_AT, sound: 'bounce' },
    { frame: BOUNCE_AT + 16, sound: 'bounce' }
  ]
  let at = SHAKE_AT
  for (let i = 0; i < t.shakes; i++) (out.push({ frame: at, sound: 'shake' }), (at += SHAKE_LEN[i]))
  if (caught) out.push({ frame: t.verdict, sound: 'caught' })
  else out.push({ frame: t.verdict + 21, sound: 'open' }, { frame: t.verdict + 22, sound: 'cry' })
  return out
}

export interface UnysCaptureScene {
  from: { x: number; y: number }
  target: { x: number; y: number } // centre du monstre sauvage
  groundY: number
  mon: Img | null
  monSize: number
}

interface Emit { spa: UnysSpaName; res: number; at: number; stop: number; pos: (t: number) => { x: number; y: number } }

/** 32 points de la scène pour une unité du monde des particules. */
const UNIT = 32

export function unysCapturePlayer(data: UnysBallData<Placed<Img>>, scene: UnysCaptureScene, shakes: number, caught: boolean) {
  const times = unysCaptureTimes(shakes, caught)
  const spas = Object.fromEntries(Object.entries(data.spas).map(([k, v]) => [k, parseSpa(v)])) as Record<UnysSpaName, Spa>
  const { from, target, groundY } = scene
  const restY = groundY - 8
  const flight = (t: number): { x: number; y: number } => {
    const k = Math.min(1, t / FLIGHT)
    return { x: from.x + (target.x - from.x) * k, y: from.y + (target.y - from.y) * k - Math.sin(Math.PI * k) * 40 }
  }
  const onTarget = (): { x: number; y: number } => target
  const onBall = (): { x: number; y: number } => ({ x: target.x, y: restY })
  const all = (spa: UnysSpaName, at: number, pos: Emit['pos'], stop = at + 60): Emit[] => spas[spa].resources.map((_, res) => ({ spa, res, at, stop, pos }))
  const emits: Emit[] = [
    { spa: 'fly', res: 0, at: 0, stop: FLIGHT, pos: flight },
    ...all('flash', FLIGHT, onTarget, FLIGHT + SHRINK),
    ...all('trap', FLIGHT, onTarget, FLIGHT + SHRINK),
    ...all('glow', FLIGHT + SHRINK, onTarget, BALL_IN),
    ...(caught ? all('stars', times.verdict, onBall) : [...all('trap', times.verdict, onBall).slice(1), ...all('burst', times.verdict + 21, onBall)])
  ]
  const running = emits.map(() => null as { sys: ParticleSystem; e: ReturnType<ParticleSystem['createEmitter']> } | null)
  let frame = -1

  const step = (): void => {
    frame++
    emits.forEach((m, i) => {
      if (frame === m.at) {
        const sys = new ParticleSystem(spas[m.spa], i + 1)
        running[i] = { sys, e: sys.createEmitter(m.res, [0, 0, 0]) }
      }
      const r = running[i]
      if (!r) return
      // la Ball en vol disparaît avec son émetteur ; les autres laissent mourir leurs particules
      if (frame >= m.stop) (m.spa === 'fly' ? (running[i] = null) : (r.e.stopEmission = true))
      r.sys.update()
    })
  }

  const ballPose = (): { pose: number; y: number; dark: number } | null => {
    if (frame < BALL_IN || (!caught && frame >= times.verdict + 21)) return null
    let seq = 0
    let since = frame
    let y = restY - DROP
    if (frame >= BALL_IN + 4) {
      const fall = Math.min(1, (frame - BALL_IN - 4) / 12)
      y += DROP * fall
      seq = 4
      since = frame - BALL_IN - 4
    }
    if (frame >= BOUNCE_AT) {
      let at = BOUNCE_AT + 4
      for (const [d, n] of HOPS) {
        if (frame < at - 4) break
        y += d * Math.max(0, Math.min(1, (frame - (at - 4)) / n))
        at += n === 4 ? 4 : n
      }
      seq = 0
    }
    let start = SHAKE_AT
    for (let i = 0; i < times.shakes && frame >= start; i++) {
      seq = i + 1
      since = frame - start
      start += SHAKE_LEN[i]
    }
    const frames = data.sequences[seq] ?? data.sequences[0]
    const total = frames.reduce((a, f) => a + f.frames, 0)
    let k = seq === 4 ? since % total : Math.min(since, total - 1)
    const at = frames.find((f) => (k -= f.frames) < 0) ?? frames[frames.length - 1]
    const dark = caught && frame >= times.verdict ? Math.min(8, (frame - times.verdict) >> 1) / 16 : 0
    return { pose: at.pose, y, dark }
  }

  /** Taille (0 à 1) et blancheur (0 à 1) du monstre à l'image courante. */
  const monState = (): { scale: number; white: number } => {
    if (frame < FLIGHT) return { scale: 1, white: 0 }
    if (frame < FLIGHT + SHRINK) return { scale: 1 - (frame - FLIGHT) / SHRINK, white: 1 }
    const out = times.verdict + 21
    if (caught || frame < out) return { scale: 0, white: 1 }
    const k = Math.min(1, (frame - out) / 20)
    return { scale: k, white: 1 - k }
  }

  const draw = (): Img => {
    const out = canvas(256, 144)
    const m = monState()
    if (scene.mon && m.scale > 0) sprite(out, scene.mon, target.x, target.y + scene.monSize / 2, scene.monSize, m.scale, m.white)
    const ball = ballPose()
    if (ball) {
      const p = data.poses[ball.pose]
      const img = ball.dark ? { ...p.img, rgba: p.img.rgba.map((v, i) => (i % 4 === 3 ? v : Math.round(v * (1 - ball.dark)))) } : p.img
      blit(out, img, Math.round(target.x + p.x), Math.round(ball.y + p.y))
    }
    emits.forEach((e, i) => {
      const r = running[i]
      if (!r) return
      const at = e.pos(frame)
      for (const q of drawParticles(r.sys, [[1, 0, 0], [0, 1, 0], [0, 0, 1], [0, 0, 0]])) quad(out, r.sys.spa, q, at.x, at.y)
    })
    return out
  }

  return { times, end: times.end, step, draw, get frame() { return frame } }
}

/** Le monstre, rétréci autour de ses pieds. */
function sprite(out: Img, src: Img, cx: number, feet: number, size: number, scale: number, white: number): void {
  const side = Math.round(size * scale)
  for (let y = 0; y < side; y++)
    for (let x = 0; x < side; x++) {
      const at = (Math.floor((y * src.height) / side) * src.width + Math.floor((x * src.width) / side)) * 4
      if (src.rgba[at + 3] < 128) continue
      const px = Math.round(cx - side / 2) + x
      const py = Math.round(feet - side) + y
      if (px < 0 || py < 0 || px >= out.width || py >= out.height) continue
      const c = [0, 1, 2].map((k) => Math.round(src.rgba[at + k] * (1 - white) + 255 * white))
      out.rgba.set([...c, 255], (py * out.width + px) * 4)
    }
}

/** Un rectangle de particule (parallélogramme : sommets 0, 1 et 3). */
function quad(out: Img, spa: Spa, q: Quad, ox: number, oy: number): void {
  const tex = spa.textures[q.texture]
  if (!tex) return
  const pts = q.v.map((v) => [ox + v[0] * UNIT, oy - v[1] * UNIT])
  const xs = pts.map((p) => p[0])
  const ys = pts.map((p) => p[1])
  const [a, b, c] = [pts[0], pts[1], pts[3]]
  const det = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
  if (Math.abs(det) < 1e-6) return
  const wrap = (t: number, repeat: boolean, flip: boolean): number => {
    if (!repeat) return Math.max(0, Math.min(1, t))
    const f = t - Math.floor(t)
    return flip && Math.floor(t) & 1 ? 1 - f : f
  }
  for (let y = Math.max(0, Math.floor(Math.min(...ys))); y < Math.min(out.height, Math.ceil(Math.max(...ys))); y++)
    for (let x = Math.max(0, Math.floor(Math.min(...xs))); x < Math.min(out.width, Math.ceil(Math.max(...xs))); x++) {
      const dx = x + 0.5 - a[0]
      const dy = y + 0.5 - a[1]
      const s = (dx * (c[1] - a[1]) - (c[0] - a[0]) * dy) / det
      const t = ((b[0] - a[0]) * dy - dx * (b[1] - a[1])) / det
      if (s < 0 || s >= 1 || t < 0 || t >= 1) continue
      const uv = [0, 1].map((k) => q.uv[0][k] + (q.uv[1][k] - q.uv[0][k]) * s + (q.uv[3][k] - q.uv[0][k]) * t)
      const tx = Math.min(tex.w - 1, Math.floor(wrap(uv[0], tex.repeatS, tex.flipS) * tex.w))
      const ty = Math.min(tex.h - 1, Math.floor(wrap(uv[1], tex.repeatT, tex.flipT) * tex.h))
      const at = (ty * tex.w + tx) * 4
      const alpha = (tex.rgba[at + 3] / 255) * (q.alpha / 31)
      if (alpha <= 0) continue
      const o = (y * out.width + x) * 4
      for (let k = 0; k < 3; k++) out.rgba[o + k] = Math.round((tex.rgba[at + k] * q.color[k]) / 31 * alpha + out.rgba[o + k] * (1 - alpha))
      out.rgba[o + 3] = Math.round(255 * alpha + out.rgba[o + 3] * (1 - alpha))
    }
}
