// Les lancers de Ball d'un combat en 3D : ils remplacent les animations 2D (début, changement, capture) et rendent
// à l'écran les mêmes signaux aux mêmes moments. Le résultat du combat et l'ordre des messages ne changent pas.
import { useEffect } from 'react'
import type { BattleMon, CaptureAnim } from '@shared/battle'
import { ballNumber } from '@shared/n3ds/ballEffect'
import type { Battle3d } from './useBattle3d'

export interface Ball3dScreen {
  three: Battle3d
  doubles: boolean
  /** [joueur, adversaire, second du joueur, second adverse] */
  mons: (BattleMon | null | undefined)[]
  sendP: 'idle' | 'run' | 'done'
  sendF: 'idle' | 'run' | 'done'
  sent(side: 0 | 1): void
  out(side: 0 | 1): void
  sendNew: { id: number; side: 0 | 1; slot: 0 | 1 | 2; reveal: () => void; resolve: () => void } | null
  newDone(): void
  recall: { id: number; side: 0 | 1; slot: 0 | 1; resolve: () => void } | null
  recallDone(pos: number): void
  anim: CaptureAnim | null
  captureDone(): void
  sparkle: [number, number]
}

export function useBall3d(s: Ball3dScreen): void {
  const on = s.three.on
  const pos = (side: number, slot: number): number => side + (slot === 1 ? 2 : 0)

  const start = (side: 0 | 1): void => {
    const places = s.doubles ? [side, side + 2] : [side]
    void Promise.all(
      places.map((p) => s.three.ball({ op: 'send', ball: ballNumber(s.mons[p]?.ball), foe: side === 1, pos: p }, s.mons[p] ?? null, () => s.out(side)))
    ).then(() => s.sent(side))
  }
  useEffect(() => {
    if (on && s.sendP === 'run') start(0)
  }, [on, s.sendP])
  useEffect(() => {
    if (on && s.sendF === 'run') start(1)
  }, [on, s.sendF])

  useEffect(() => {
    const next = s.sendNew
    if (!on || !next) return
    const p = pos(next.side, next.slot)
    void s.three.ball({ op: 'send', ball: ballNumber(s.mons[p]?.ball), foe: next.side === 1, pos: p }, s.mons[p] ?? null, next.reveal).then(() => {
      next.resolve()
      s.newDone()
    })
  }, [on, s.sendNew?.id])

  useEffect(() => {
    const back = s.recall
    if (!on || !back) return
    const p = pos(back.side, back.slot)
    void s.three.ball({ op: 'recall', ball: ballNumber(s.mons[p]?.ball), pos: p }, null).then(() => {
      s.recallDone(p)
      back.resolve()
    })
  }, [on, s.recall?.id])

  useEffect(() => {
    const anim = s.anim
    if (!on || !anim) return
    void s.three.ball({ op: 'capture', ball: ballNumber(anim.ball), shakes: Math.min(3, anim.shakes), caught: anim.caught, pos: 1 }, null).then(() => s.captureDone())
  }, [on, s.anim?.id])

  useEffect(() => {
    if (on && s.sparkle[0] > 0) s.three.sparkle(0)
  }, [s.sparkle[0]])
  useEffect(() => {
    if (on && s.sparkle[1] > 0) s.three.sparkle(1)
  }, [s.sparkle[1]])
}
