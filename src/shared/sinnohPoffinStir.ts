// La marmite des Poffins, image par image (30 par seconde) : la pâte a de l'élan, on l'entretient en tournant dans
// le sens de la flèche. Trois temps de 20 secondes au plus, ou 16 tours. Trop vite : ça déborde ; trop lent : ça brûle.
import type { Rng } from './catch'
import { STIR_FAST, STIR_SLOW, newStir, stirStep, type Stir } from './sinnohPoffin'

export const TICK_MS = 1000 / 30
export const PHASES = 3
export const PHASE_FRAMES = 600
export const PHASE_TURNS = 16
const PUSH = [8, 7, 7] // ce qu'un geste donne d'élan (sur 204), par temps
const DRAG = [64, 72, 80] // ce que la pâte en perd à chaque image
const SWAP = [150, 120, 90] // images suivies dans le bon sens avant que la flèche puisse changer (+ 0 à 59)
const UNIT = 160 // élan par pixel parcouru
const RIM = Math.trunc(2 * 68 * 3.14) // tour de la marmite en pixels

export interface Pot {
  speed: number // élan signé ; positif : sens des aiguilles d'une montre
  angle: number // 0 à 65535
  turns: number // tours faits dans le bon sens pendant ce temps
  phase: number // 0 à 2 ; 3 : cuit
  phaseFrames: number
  frames: number
  dir: 0 | 1 // sens demandé : 0 aiguilles d'une montre
  wait: number
  bias: number
  stir: Stir
}
export type PotEvent = 'turn' | 'arrow' | 'spill' | 'smoke' | 'burn' | 'phase' | 'done'

export const newPot = (): Pot => ({ speed: 0, angle: 0, turns: 0, phase: 0, phaseFrames: 0, frames: 0, dir: 0, wait: -1, bias: 0, stir: newStir() })

/** Une image. `move` : chemin parcouru par la cuillère (pixels de l'écran, signe = sens). */
export function potStep(p: Pot, move: number, rng: Rng): PotEvent[] {
  const out: PotEvent[] = []
  if (p.phase >= PHASES) return out
  p.speed += Math.trunc((move * UNIT * PUSH[p.phase]) / 204)
  p.speed = p.speed > 0 ? Math.max(0, p.speed - DRAG[p.phase]) : Math.min(0, p.speed + DRAG[p.phase])
  p.speed = Math.max(-STIR_FAST, Math.min(STIR_FAST, p.speed))
  const before = p.angle
  p.angle = (before + Math.trunc((Math.trunc(p.speed / UNIT) * 0xffff) / RIM)) & 0xffff
  const follows = p.dir === 0 ? p.speed > 0 : p.speed < 0
  if (follows && (p.dir === 0 ? before > p.angle : before < p.angle)) {
    p.turns++
    out.push('turn')
  }
  // la flèche n'avance vers son changement que si l'on ne tourne pas à l'envers
  if (follows || p.speed === 0) {
    if (p.wait < 0) {
      const roll = Math.floor(rng() * 5)
      const next = roll <= p.bias ? 1 : 0
      if (next !== p.dir) {
        p.dir = next
        p.bias = 2
        out.push('arrow')
      } else p.bias = next === 1 ? Math.max(0, p.bias - 1) : Math.min(4, p.bias + 1)
      p.wait = SWAP[p.phase] + Math.floor(rng() * 60)
    }
    p.wait--
  }
  const { burns, spills, smoking } = p.stir
  stirStep(p.stir, p.speed, p.phase)
  if (p.stir.spills > spills) out.push('spill')
  if (p.stir.burns > burns) out.push('burn')
  else if (p.stir.smoking && !smoking) out.push('smoke')
  p.frames++
  p.phaseFrames++
  if (p.phaseFrames >= PHASE_FRAMES || p.turns >= PHASE_TURNS) {
    p.phase++
    p.phaseFrames = 0
    p.turns = 0
    out.push(p.phase >= PHASES ? 'done' : 'phase')
  }
  return out
}

/** La pâte du temps en cours s'efface pour laisser voir la suivante : 1 pleine, 0 partie. */
export const batterFade = (p: Pot): number => Math.max(0, Math.min(1, (PHASE_FRAMES - p.phaseFrames) / 60, (PHASE_TURNS - p.turns) / 5))

/** Grossissement de la pâte lancée vite (1 à 1,25). */
export const swell = (p: Pot): number => 1 + (0.25 * Math.max(0, Math.abs(p.speed) - STIR_SLOW)) / (STIR_FAST - STIR_SLOW)
