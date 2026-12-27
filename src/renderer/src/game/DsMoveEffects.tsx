// Effet chiffré à côté des écrans DS : la console n'affiche que la description de l'attaque.
import { useMoveDetail } from './MoveInfo'

export default function DsMoveEffects({ move }: { move: number | undefined }) {
  const d = useMoveDetail(move)
  if (!d || d.effects.length === 0) return null
  return (
    <div data-move-info className="pointer-events-none absolute left-1 top-1 z-10 flex w-[150px] flex-col gap-1 border-2 border-[var(--accent)] bg-slate-900 px-2 py-1 text-left text-[12px] font-semibold leading-snug text-white">
      {d.effects.map((e) => (
        <div key={e}>{e}</div>
      ))}
    </div>
  )
}
