// Rubans de concours de Sinnoh sur la fiche d'un {#Mon} : noms et descriptions lus dans la ROM de Platine.
import { useEffect, useState } from 'react'

export function SinnohRibbons({ ribbons }: { ribbons?: number[] }) {
  const [texts, setTexts] = useState<string[][]>([])
  const has = !!ribbons?.some((r) => r > 0)
  useEffect(() => {
    if (has) void window.api.sinnohContest({ kind: 'ribbons' }).then((t) => setTexts(t ?? []))
  }, [has])
  if (!has) return null
  // tous les rubans gagnés : chaque rang atteint en garde un
  const rows = (ribbons ?? []).flatMap((n, type) => Array.from({ length: Math.min(4, n) }, (_, rank) => type * 4 + rank))
  // sous la ligne de l'hexagone ; au-delà de deux rubans, noms seuls sur deux colonnes (description au survol)
  return (
    <ul className="mt-4 grid max-h-[150px] shrink-0 grid-cols-2 gap-x-3 gap-y-1 overflow-y-auto text-xs text-amber-200">
      {rows.map((id) => (
        <li key={id} title={texts[id]?.[1]} className="leading-tight">
          <span className="font-bold">{texts[id]?.[0]}</span>
          {rows.length <= 2 && <span className="block text-slate-400">{texts[id]?.[1]}</span>}
        </li>
      ))}
    </ul>
  )
}
