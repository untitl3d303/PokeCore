// Animation de la capture, dans l'esprit du jeu : lancer en arc, ouverture et absorption du monstre,
// chute avec rebonds, secousses, puis « clic » avec étoiles (capturé) ou ouverture (libéré).
// Tout est calculé en fonction du temps : le dessin (CaptureAnimation.tsx) ne fait que l'afficher.
export interface Pt {
  x: number
  y: number
}

export interface BallAnimParams {
  shakes: number // 0 à 3
  caught: boolean
}

export interface BallGeometry {
  from: Pt // départ de la balle (côté du joueur)
  target: Pt // centre du monstre sauvage
  groundY: number // hauteur où la balle retombe
}

// Tuiles de ui-particles.png : 0 trait « \ », 1 trait vertical, 2 trait horizontal, 3 étoile jaune.
export interface Sparkle {
  tile: number
  x: number
  y: number
  alpha: number
  flipX?: boolean
}

export interface BallFrame {
  ball: { visible: boolean; x: number; y: number; rot: number; open: boolean; dim: boolean }
  foe: { visible: boolean; x: number; y: number; scale: number; white: number }
  sparkles: Sparkle[]
  done: boolean
}

export const FPS = 60
const THROW = 34
const OPEN_END = 56
const DROP_END = 102
const SHAKE_START = 132
const SHAKE_LEN = 40
const SHAKE_STEP = 60
const CAUGHT_LEN = 60
const FAIL_LEN = 36

const lerp = (a: number, b: number, t: number): number => a + (b - a) * t
const clamp01 = (t: number): number => Math.max(0, Math.min(1, t))

export function totalFrames(p: BallAnimParams): number {
  return SHAKE_START + p.shakes * SHAKE_STEP + (p.caught ? CAUGHT_LEN : FAIL_LEN)
}

// Sons de la capture, numéros relevés dans le code de la ROM FR (battle_anim_special, 0x80EFB60-0x80F032C) :
// lancer 54, ouverture/absorption 53, rebonds 49 puis 50, 51, secousses 23, clic de capture 247, balle qui s'ouvre (monstre libéré) 15.
export const BALL_SE = { throw: 54, absorb: 53, bounce: [49, 50, 51, 52], shake: 23, caught: 247, open: 15 } as const
// Émeraude : la liste des chansons a 7 sons de plus avant ceux-ci (lancer 61, absorption 60, rebonds 56 à 59), et le clic de capture est
// celui de Rouge Feu recopié en 254 ; secousse 23 et ouverture 15 inchangées. Vérifié dans les ROM FR et USA : appels de PlaySE (0x80A37B8)
// avec ces constantes dans les fonctions de la Ball (rebonds 0x80758A0-0x80758B8, lancer 0x80755FA, clic 0x80F59F0), scripts/ballse.mjs.
export type BallSe = { throw: number; absorb: number; bounce: readonly number[]; shake: number; caught: number; open: number }
export const BALL_SE_EMERALD: BallSe = { throw: 61, absorb: 60, bounce: [56, 57, 58, 59], shake: 23, caught: 254, open: 15 }
export function ballSeOf(engine: string | undefined): BallSe {
  return engine === 'emerald' ? BALL_SE_EMERALD : BALL_SE
}

export function captureSounds(p: BallAnimParams, ids: BallSe = BALL_SE): { frame: number; se: number }[] {
  const out: { frame: number; se: number }[] = [
    { frame: 0, se: ids.throw },
    { frame: THROW, se: ids.absorb },
    { frame: 76, se: ids.bounce[0] },
    { frame: 92, se: ids.bounce[1] },
    { frame: DROP_END, se: ids.bounce[2] }
  ]
  for (let i = 0; i < p.shakes; i++) out.push({ frame: SHAKE_START + i * SHAKE_STEP, se: ids.shake })
  out.push({ frame: SHAKE_START + p.shakes * SHAKE_STEP, se: p.caught ? ids.caught : ids.open })
  return out
}

export function totalMs(p: BallAnimParams): number {
  return (totalFrames(p) * 1000) / FPS
}

// Huit traits qui s'écartent du centre (ouverture de la balle).
function burst(center: Pt, progress: number): Sparkle[] {
  if (progress < 0 || progress >= 1) return []
  const r = 6 + 16 * progress
  const dirs: [number, number, number, boolean][] = [
    [1, 0, 2, false],
    [-1, 0, 2, false],
    [0, 1, 1, false],
    [0, -1, 1, false],
    [0.7, 0.7, 0, false],
    [-0.7, -0.7, 0, false],
    [0.7, -0.7, 0, true],
    [-0.7, 0.7, 0, true]
  ]
  return dirs.map(([dx, dy, tile, flipX]) => ({
    tile,
    x: center.x + dx * r,
    y: center.y + dy * r,
    alpha: 1 - progress,
    flipX
  }))
}

// Étoiles du « clic » : elles jaillissent vers le haut puis retombent.
function stars(center: Pt, t: number): Sparkle[] {
  if (t < 0 || t >= 1) return []
  const f = t * 40
  const angles = [-150, -120, -90, -60, -30]
  return angles.map((a) => {
    const rad = (a * Math.PI) / 180
    return {
      tile: 3,
      x: center.x + Math.cos(rad) * 0.9 * f,
      y: center.y + Math.sin(rad) * 0.9 * f + 0.02 * f * f,
      alpha: 1 - t * t
    }
  })
}

// Envoi d'un monstre : la balle part de la main du dresseur, retombe sur la plateforme, s'ouvre en étoile,
// puis le monstre apparaît. Durées en images à 60/s : RECONSTITUTION (le jeu les calcule par du code compilé).
export interface SendOutGeometry {
  from: Pt // main du dresseur
  to: Pt // centre où le monstre apparaît
  delayFrames?: number // attente avant le lancer (le dresseur lève le bras)
  arc?: number // hauteur de l'arc, en pixels
}

export interface SendOutFrame {
  ball: { visible: boolean; x: number; y: number; rot: number; open: boolean }
  sparkles: Sparkle[]
  revealed: boolean // le monstre peut être affiché
  done: boolean
}

const SEND_THROW = 26
const SEND_OPEN = 16
const SEND_REVEAL = 6

export function sendOutMs(g: SendOutGeometry): number {
  return (((g.delayFrames ?? 0) + SEND_THROW + SEND_OPEN) * 1000) / FPS
}

export function sendOutFrame(g: SendOutGeometry, ms: number): SendOutFrame {
  const f = (ms * FPS) / 1000 - (g.delayFrames ?? 0)
  const ball = { visible: f >= 0, x: g.from.x, y: g.from.y, rot: 0, open: false }
  let sparkles: Sparkle[] = []
  if (f >= 0 && f < SEND_THROW) {
    const q = f / SEND_THROW
    ball.x = lerp(g.from.x, g.to.x, q)
    ball.y = lerp(g.from.y, g.to.y, q) - (g.arc ?? 24) * Math.sin(Math.PI * q)
    ball.rot = q * 540
  } else if (f >= SEND_THROW) {
    const into = f - SEND_THROW
    ball.x = g.to.x
    ball.y = g.to.y
    ball.open = into < 12
    ball.visible = into < 12
    sparkles = burst(g.to, into / SEND_OPEN)
  }
  const revealed = f >= SEND_THROW + SEND_REVEAL
  return { ball, sparkles, revealed, done: f >= SEND_THROW + SEND_OPEN }
}

// Rappel d'un monstre (« X, reviens ! ») : la balle s'ouvre, un rayon rouge va chercher le monstre qui devient
// blanc, rétrécit dans le rayon, puis la balle se referme. Durées en images à 60/s : RECONSTITUTION.
export interface RecallGeometry {
  from: Pt // la balle du dresseur
  to: Pt // centre du monstre rappelé
  delayFrames?: number
}

export interface RecallFrame {
  ball: { visible: boolean; x: number; y: number; open: boolean }
  beam: { visible: boolean; x1: number; y1: number; x2: number; y2: number; alpha: number }
  mon: { visible: boolean; scale: number; white: number }
  sparkles: Sparkle[]
  done: boolean
}

const RECALL_OPEN = 8
const RECALL_BEAM = 12
const RECALL_SHRINK = 14
const RECALL_CLOSE = 8
const RECALL_TOTAL = RECALL_OPEN + RECALL_BEAM + RECALL_SHRINK + RECALL_CLOSE

export function recallMs(g: RecallGeometry): number {
  return (((g.delayFrames ?? 0) + RECALL_TOTAL) * 1000) / FPS
}

export function recallFrame(g: RecallGeometry, ms: number): RecallFrame {
  const f = (ms * FPS) / 1000 - (g.delayFrames ?? 0)
  const ball = { visible: f >= 0 && f < RECALL_TOTAL, x: g.from.x, y: g.from.y, open: f >= 0 && f < RECALL_OPEN + RECALL_BEAM + RECALL_SHRINK }
  const beam = { visible: false, x1: g.from.x, y1: g.from.y, x2: g.from.x, y2: g.from.y, alpha: 1 }
  const mon = { visible: f < RECALL_OPEN + RECALL_BEAM + RECALL_SHRINK, scale: 1, white: 0 }
  let sparkles: Sparkle[] = []
  if (f >= 0 && f < RECALL_OPEN) sparkles = burst(g.from, f / RECALL_OPEN)
  if (f >= RECALL_OPEN && f < RECALL_OPEN + RECALL_BEAM) {
    const q = (f - RECALL_OPEN) / RECALL_BEAM // le rayon s'allonge jusqu'au monstre qui blanchit
    beam.visible = true
    beam.x2 = lerp(g.from.x, g.to.x, q)
    beam.y2 = lerp(g.from.y, g.to.y, q)
    mon.white = q
  } else if (f >= RECALL_OPEN + RECALL_BEAM && f < RECALL_OPEN + RECALL_BEAM + RECALL_SHRINK) {
    const q = (f - RECALL_OPEN - RECALL_BEAM) / RECALL_SHRINK // le monstre rétrécit, le rayon se rétracte
    beam.visible = true
    beam.x2 = lerp(g.to.x, g.from.x, q)
    beam.y2 = lerp(g.to.y, g.from.y, q)
    mon.white = 1
    mon.scale = 1 - q
  } else if (f >= RECALL_OPEN + RECALL_BEAM + RECALL_SHRINK) {
    mon.visible = false
    mon.scale = 0
    mon.white = 1
  }
  return { ball, beam, mon, sparkles, done: f >= RECALL_TOTAL }
}

export function ballFrame(p: BallAnimParams, g: BallGeometry, ms: number): BallFrame {
  const f = (ms * FPS) / 1000
  const end = totalFrames(p)
  const shakeEnd = SHAKE_START + p.shakes * SHAKE_STEP
  const foe = { visible: true, x: g.target.x, y: g.target.y, scale: 1, white: 0 }
  const ball = { visible: true, x: g.target.x, y: g.target.y, rot: 0, open: false, dim: false }
  let sparkles: Sparkle[] = []

  if (f < THROW) {
    const q = f / THROW
    ball.x = lerp(g.from.x, g.target.x, q)
    ball.y = lerp(g.from.y, g.target.y, q) - 36 * Math.sin(Math.PI * q)
    ball.rot = q * 720
  } else if (f < OPEN_END) {
    ball.open = f < 52
    sparkles = burst(g.target, (f - THROW) / 14)
    if (f < 40) foe.white = clamp01((f - THROW) / 6)
    else {
      foe.white = 1
      foe.scale = 1 - clamp01((f - 40) / 16)
    }
  } else {
    foe.visible = false
    if (f < DROP_END) {
      if (f < 76) ball.y = g.target.y + (g.groundY - g.target.y) * ((f - OPEN_END) / 20) ** 2
      else if (f < 92) ball.y = g.groundY - 10 * Math.sin((Math.PI * (f - 76)) / 16)
      else ball.y = g.groundY - 4 * Math.sin((Math.PI * (f - 92)) / 10)
    } else ball.y = g.groundY
    if (f >= SHAKE_START && f < shakeEnd) {
      const into = (f - SHAKE_START) % SHAKE_STEP
      if (into < SHAKE_LEN) ball.rot = 20 * Math.sin((2 * Math.PI * into) / SHAKE_LEN)
    }
    if (f >= shakeEnd) {
      const after = f - shakeEnd
      if (p.caught) {
        ball.dim = true
        sparkles = stars({ x: ball.x, y: ball.y }, after / CAUGHT_LEN)
      } else {
        ball.open = after < 10
        ball.visible = after < 12
        sparkles = burst({ x: ball.x, y: ball.y }, after / 14)
        foe.visible = after >= 4
        foe.scale = clamp01((after - 4) / 16)
        foe.white = 1 - clamp01((after - 4) / 16)
        foe.y = g.target.y
      }
    }
  }
  return { ball, foe, sparkles, done: f >= end }
}
