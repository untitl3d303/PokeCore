// Fiche de l'attaque sous le curseur, posée au-dessus du menu de combat (souris, clavier et manette).
import { createPortal } from 'react-dom'
import MoveInfo from './MoveInfo'

export default function BattleMoveInfo({ move, slot }: { move: string; slot?: HTMLElement | null }) {
  const card = <MoveInfo move={move} className="max-w-[34rem]" />
  if (!slot) return <div className="mt-2">{card}</div>
  return createPortal(<div className="pointer-events-none absolute inset-x-0 bottom-full z-10 flex justify-center px-2 pb-1">{card}</div>, slot)
}
