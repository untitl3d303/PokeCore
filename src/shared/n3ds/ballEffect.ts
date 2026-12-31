// Lancers de Ball en 3D : on met bout à bout les séquences d'Ultra-Soleil (envoi 1016, rappel 1013, capture 828,
// secousses 829 à 831, réussite 832, évasion 833/839/835/836) et on y pose le modèle 3D de la Ball lancée.
// Supposé : la commande 0x46 crée la Ball, 0x52 dit si elle est dans la main (ignorée). À nous : le vol jusqu'à la
// cible, le départ de l'envoi du joueur (bas de l'écran), la Ball du rappel (la séquence n'en crée pas) et la lueur
// qui y rentre.
import { ballNumber as keyNumber } from '../balls'
import { CMD } from './effectCommands'
import { params, type Command, type Sequence } from './effectSequence'

/**
 * Numéro du modèle (ob0201 à ob0226, dans l'ordre des Ball du jeu : vérifié sur les 26 textures) pour une clé du Sac ;
 * inconnue : la Ball ordinaire. Les clés « item:N » des jeux DS sont lues par shared/balls.
 */
export const ballNumber = (id: string | undefined): number => (id === 'dreamball' ? 25 : id === 'beastball' ? 26 : keyNumber(id ?? '') || 4)

/** archive et entrée du modèle de la Ball n (1 à 26) */
export const BALL_MODELS = 'a/1/7/4'
export const ballEntry = (n: number): number => 92 + n
/** numéro de ressource donné au modèle de la Ball dans l'effet */
export const BALL_RESOURCE = 900000

export interface BallPlay {
  op: 'send' | 'recall' | 'capture'
  /** 1 à 26 */
  ball: number
  /** envoi adverse */
  foe?: boolean
  shakes?: number
  caught?: boolean
}

const BASE = 1_000_000
const OPS = ['send', 'recall', 'capture'] as const

export const ballCode = (p: BallPlay): number =>
  BASE + OPS.indexOf(p.op) * 10000 + ((p.shakes ?? 0) * 4 + (p.caught ? 2 : 0) + (p.foe ? 1 : 0)) * 100 + p.ball

export function readBallCode(code: number): BallPlay | null {
  if (code < BASE) return null
  const rest = code - BASE
  const v = Math.floor(rest / 100) % 100
  return { op: OPS[Math.floor(rest / 10000)], ball: rest % 100, foe: (v & 1) === 1, caught: (v & 2) === 2, shakes: v >> 2 }
}

const SHAKES = [829, 830, 831]
const BROKE = [833, 839, 835, 836]

/** entrées de a/0/8/8 à jouer l'une après l'autre */
export function ballParts(p: BallPlay): number[] {
  if (p.op === 'send') return [1016]
  if (p.op === 'recall') return [1013]
  const n = Math.max(0, Math.min(3, p.shakes ?? 0))
  return [828, ...SHAKES.slice(0, n), p.caught ? 832 : BROKE[n]]
}

const bytes = (ints: number[], floats: Record<number, number> = {}): Uint8Array => {
  const out = new Uint8Array(ints.length * 4)
  const view = new DataView(out.buffer)
  ints.forEach((v, i) => view.setInt32(i * 4, v, true))
  for (const [i, v] of Object.entries(floats)) view.setFloat32(Number(i) * 4, v, true)
  return out
}

/** place d'un objet modèle : côté, point, décalage, entre deux images */
const move = (object: number, start: number, end: number, side: number, point: number, at: [number, number, number]): Command => ({
  start, end, object, parent: 0, flag: 0, code: CMD.modelPosition,
  data: bytes([side, point, 0, 0, 0, 0, 0, 0, 0, 0, 0], { 2: at[0], 3: at[1], 4: at[2] })
})

/** à nous : la Ball est grossie (7 unités, illisible de loin) et la capture vue de près */
const BALL_SIZE = { send: 3.6, recall: 3.2, capture: 2.2 }
/** à nous : au rappel, la Ball au-dessus du {#Mon} (côté 1, point 15) */
const RECALL_AT: [number, number, number] = [0, 85, 0]
/** à nous : à la capture, la Ball un peu devant le {#Mon} visé, sinon son corps et l'aura la cachent */
const IN_FRONT = -32
/** à nous : les lueurs de la capture ramenées à la taille d'un {#Mon} moyen, sinon elles remplissent le gros plan */
const GLOW = 0.5
/** à nous : l’éclat de l’évasion (très grand dans la ROM) encore réduit */
const BURST = 0.3
/** objet ajouté (aucune séquence n'en a autant) */
const OWN_BALL = 99

const sized = (object: number, start: number, size: number): Command => ({
  start, end: start, object, parent: 0, flag: 0, code: CMD.modelScale,
  data: bytes([0, 0, 0], { 0: size, 1: size, 2: size })
})

/** un plan : la caméra et ce qu'elle regarde, autour d'un point du {#Mon} visé (5 : milieu du corps, 0 : le sol) */
const shot = (start: number, end: number, point: number, eye: [number, number, number], look: number): Command => ({
  start, end, object: 0, parent: 0, flag: 0, code: CMD.camera,
  data: bytes([1, point, 0, 0, 0, 0, 0, 0], { 2: eye[0], 3: eye[1], 4: eye[2], 6: look })
})
const WIDE: [number, number, number] = [55, 45, -340]

/**
 * À nous (les séquences de capture n'ont aucun plan de caméra) : le {#Mon} et la Ball ouverte au-dessus de lui ; la
 * chute jusqu'au sol, puis la Ball de près pour les secousses ; du recul s'il s'échappe. `last` : début de la fin.
 */
const captureCamera = (last: number, duration: number, caught: boolean): Command[] => [
  shot(6, 18, 5, WIDE, 35),
  shot(52, 74, 0, [45, 70, -270], 40),
  shot(78, 94, 0, [28, 52, -125], 12),
  ...(caught ? [] : [shot(last, last + 7, 5, WIDE, 0)]),
  { start: duration - 10, end: duration - 1, object: 0, parent: 0, flag: 0, code: CMD.cameraReset, data: bytes([1]) }
]

const BALL_CREATE = 0x46
const BALL_HAND = 0x52

/** une séquence unique à partir des parties (lues dans la ROM) */
export function joinBall(parts: Sequence[], play: BallPlay): Sequence {
  const commands: Command[] = []
  let offset = 0
  let last = 0
  parts.forEach((part, at) => {
    const glow = !play.caught && at === parts.length - 1 ? BURST : GLOW
    let thrown: number | null = null
    last = offset
    const balls = new Set(part.commands.filter((c) => c.code === BALL_CREATE).map((c) => c.object))
    for (const c of part.commands) {
      const start = offset + c.start
      let next: Command = { ...c, start, end: offset + c.end }
      if (c.code === CMD.model || c.code === BALL_CREATE) {
        // sans fin propre, l'objet reste jusqu'au bout de sa partie
        next.end = c.end > c.start ? next.end : offset + part.duration
        if (c.code === BALL_CREATE) {
          next = { ...next, code: CMD.model, data: bytes([BALL_RESOURCE]) }
          commands.push(sized(c.object, start, BALL_SIZE[play.op]))
        }
      } else if (c.code === BALL_HAND && play.op === 'capture' && offset === 0 && params(c).int(0) === 1) thrown = c.object
      else if (play.op === 'send' && !play.foe && c.code === CMD.modelPosition && c.start === 0) next.data = withFloat(c.data, 3, 0)
      else if (play.op === 'recall' && c.code === CMD.particlePosition && c.end > c.start) next.data = withFloat(withFloat(c.data, 3, RECALL_AT[1]), 4, RECALL_AT[2])
      if (play.op === 'capture' && c.code === CMD.modelPosition && balls.has(c.object) && params(c).int(0) === 1) next.data = withFloat(next.data, 4, params(c).float(4) + IN_FRONT)
      if (play.op === 'capture' && c.code === CMD.particleScale) for (const word of [0, 1, 2]) next.data = withFloat(next.data, word, params(c).float(word) * glow)
      commands.push(next)
    }
    if (thrown !== null) {
      commands.push(move(thrown, 0, 0, 0, 5, [0, -40, -120]), move(thrown, 1, 8, 0, 5, [0, 120, 150]), move(thrown, 9, 15, 1, 5, [0, 0, IN_FRONT]))
    }
    offset += part.duration
  })
  if (play.op === 'capture') commands.push(...captureCamera(last, offset, !!play.caught))
  if (play.op === 'recall') {
    const create: Command = { start: 0, end: offset - 6, object: OWN_BALL, parent: 0, flag: 0, code: CMD.model, data: bytes([BALL_RESOURCE]) }
    commands.push(create, sized(OWN_BALL, 0, BALL_SIZE.recall), move(OWN_BALL, 0, 0, 1, 15, RECALL_AT))
  }
  commands.sort((a, b) => a.start - b.start)
  return { duration: offset, commands, error: null }
}

function withFloat(data: Uint8Array, word: number, value: number): Uint8Array {
  const out = data.slice()
  if (word * 4 + 4 <= out.length) new DataView(out.buffer).setFloat32(word * 4, value, true)
  return out
}
