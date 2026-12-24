// Résumé à Platine : les qualités de concours montées par les Poffins (absentes tant qu'il n'en a mangé aucun).
import { tr } from '@shared/lang/tr'
import type { Conditions } from '@shared/pokeblock'

export function SinnohConditions({ cond }: { cond?: Conditions }) {
  if (!cond) return null
  const rows: [string, number][] = [
    [tr('Sang-froid', 'Cool'), cond.cool], [tr('Beauté', 'Beauty'), cond.beauty], [tr('Grâce', 'Cute'), cond.cute],
    [tr('Intelligence', 'Smart'), cond.smart], [tr('Robustesse', 'Tough'), cond.tough], [tr('Lustre', 'Sheen'), cond.sheen]
  ]
  return (
    <dl className="grid grid-cols-[auto_auto] gap-x-3 text-xs">
      {rows.map(([name, v]) => (
        <div key={name} className="contents">
          <dt className="text-slate-400">{name}</dt>
          <dd className="text-right tabular-nums">{v}</dd>
        </div>
      ))}
    </dl>
  )
}
