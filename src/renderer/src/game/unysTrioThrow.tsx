// Combats à trois de Blanc 2 : au début, les trois Balls d'un dresseur partent l'une après l'autre.
import type { BattleUi } from '@shared/battleUi'
import { dsSceneGround } from '@shared/dsStage'
import SendOutAnimation from './SendOutAnimation'

const APART = 9 // images de la console entre deux lancers
const ABOVE = 22 // la Ball s'ouvre au-dessus du sol de sa place (unités de la scène)

interface Props {
  ui: BattleUi
  side: 0 | 1
  shape: 'triple' | 'rotation'
  from: { x: number; y: number }
  sceneW: number
  sceneH: number
  onReveal: (pos: number) => void // position 0-5 sur la scène
  onDone: () => void // la dernière Ball est ouverte
}

/** Où la Ball s'ouvre pour la place `slot` (aussi pour un remplaçant en cours de combat). */
export function trioSpot(side: 0 | 1, slot: 0 | 1 | 2, shape: 'triple' | 'rotation'): { x: number; y: number } {
  const g = dsSceneGround(side, slot, shape)
  return { x: g.x, y: g.y - ABOVE }
}

export default function UnysTrioThrow({ ui, side, shape, from, sceneW, sceneH, onReveal, onDone }: Props) {
  return (
    <>
      {([0, 1, 2] as const).map((slot) => {
        return (
          <SendOutAnimation
            key={slot}
            ui={ui}
            geometry={{ from, to: trioSpot(side, slot, shape), delayFrames: (side ? 4 : 20) + slot * APART, arc: side ? 14 : 26 }}
            sceneW={sceneW}
            sceneH={sceneH}
            onReveal={() => onReveal(side + 2 * slot)}
            onDone={slot === 2 ? onDone : () => {}}
          />
        )
      })}
    </>
  )
}
