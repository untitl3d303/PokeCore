// Roulette : animations des sprites (suites d'images avec durée), comme les commandes d'animation de la console.
import type { RAnim, RSprite } from './rouletteSimTypes'

// [tuile, durée] ; loop = indice où sauter à la fin (undefined : s'arrête)
interface Seq { f: [number, number][]; loop?: number }
const ball = (d: number): Seq => ({ f: [[0, d], [4, d], [8, d], [4, d]], loop: 0 })
export const BALL_SEQ: Seq[] = [
  ball(5), ball(10), ball(15), // 0 rapide, 1 moyenne, 2 lente
  { f: [[4, 2], [8, 5], [4, 5], [12, 5]] }, // 3..6 : pose sur l'image 0..3 de la roulée
  { f: [[8, 2], [4, 5], [0, 5], [12, 5]] },
  { f: [[4, 2], [0, 4], [4, 4], [8, 4], [12, 4]] },
  { f: [[0, 2], [4, 5], [8, 5], [12, 5]] },
  { f: [[0, 2], [4, 5], [8, 5], [12, 5]] },
  { f: [[12, 0]] } // 8 immobile
]
export const SHROOM_SEQ: Seq[] = [{ f: [[0, 6], [16, 6], [32, 6], [48, 6], [32, 6], [64, 6]], loop: 2 }]
// Oiseau : 0/1 plané (gauche/droite), 2/3 porte la bille (lent), 4/5 s'envole (rapide)
const wing = (d: number): Seq => ({ f: [[80, d], [96, d]], loop: 0 })
export const TAILLOW_SEQ: Seq[] = [{ f: [[80, 10]] }, { f: [[80, 10]] }, wing(20), wing(20), wing(10), wing(10)]
export const DUMMY_SEQ: Seq[] = [{ f: [[0, 0]] }]

export const newAnim = (): RAnim => ({ num: 0, idx: 0, left: 0, paused: false, ended: false })

export function startAnim(a: RAnim, seqs: Seq[], num: number): void {
  a.num = num
  a.idx = 0
  a.left = seqs[num].f[0][1]
  a.paused = false
  a.ended = false
}

// Une image d'animation (après le rappel du sprite, comme la console).
export function tickAnim(a: RAnim, seqs: Seq[]): void {
  if (a.paused || a.ended) return
  const s = seqs[a.num]
  if (a.left > 0) a.left--
  if (a.left > 0) return
  const nx = a.idx + 1
  if (nx >= s.f.length) {
    if (s.loop === undefined) {
      a.ended = true
      return
    }
    a.idx = s.loop
  } else a.idx = nx
  a.left = s.f[a.idx][1]
}

export const imgOf = (a: RAnim, seqs: Seq[]): number => seqs[a.num].f[Math.min(a.idx, seqs[a.num].f.length - 1)][0]

export function newSprite(x = 0, y = 0): RSprite {
  return { visible: true, x, y, x2: 0, y2: 0, follow: false, blend: false, scaleX: 256, scaleY: 256, anim: newAnim() }
}
