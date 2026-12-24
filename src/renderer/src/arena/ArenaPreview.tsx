// Aperçu d'équipe de l'Arène : je choisis, dans l'ordre, les monstres qui combattent (les premiers entrent en tête).
// L'équipe adverse est montrée seulement si les règles le permettent (« aperçu des équipes »).
import { useState } from 'react'
import { tr } from '@shared/lang/tr'
import type { ArenaPreviewMon } from '@shared/arena/battle'
import MonIcon from '../game/MonIcon'
import { arenaBattleOrder, type ArenaPreviewSnap } from '../net/arenaBattle'

function Mon({ m, n, onClick }: { m: ArenaPreviewMon; n?: number; onClick?: () => void }) {
  const sex = m.gender === 'M' ? '♂' : m.gender === 'F' ? '♀' : ''
  return (
    <button
      type="button"
      tabIndex={-1}
      disabled={!onClick}
      onClick={onClick}
      className={`relative flex items-center gap-2 rounded-lg border px-2 py-1 text-left text-sm ${n !== undefined ? 'border-amber-400 bg-amber-500/20' : 'border-slate-600 bg-slate-800/80'} ${onClick ? 'hover:border-amber-300' : 'cursor-default'}`}
    >
      {m.dexNum > 0 && <MonIcon n={m.dexNum} form={m.form} />}
      <span className="min-w-0 flex-1 truncate">
        {m.name} {sex && <span className={m.gender === 'M' ? 'text-sky-300' : 'text-rose-300'}>{sex}</span>}
        {m.shiny && <span className="text-amber-300"> ✦</span>}
        <span className="block text-xs text-slate-400">{tr('N.', 'Lv.')}{m.level}</span>
      </span>
      {n !== undefined && <span className="rounded-full bg-amber-400 px-2 text-xs font-bold text-black">{n + 1}</span>}
    </button>
  )
}

export default function ArenaPreview({ p, opponent, doubles }: { p: ArenaPreviewSnap; opponent: string; doubles: boolean }) {
  const [order, setOrder] = useState<number[]>([])
  const toggle = (i: number): void => setOrder((o) => (o.includes(i) ? o.filter((x) => x !== i) : o.length < p.pick ? [...o, i] : o))
  const lead = doubles ? 2 : 1
  return (
    <div className="fixed inset-0 z-[61] flex items-center justify-center bg-black/80 p-4 text-white">
      <div className="w-full max-w-2xl rounded-xl border border-slate-600 bg-slate-900 p-5">
        <h2 className="mb-1 text-xl font-bold">{tr('Aperçu des équipes', 'Team preview')}</h2>
        <p className="mb-4 text-sm text-slate-400">
          {tr(
            `Choisis ${p.pick} monstre${p.pick > 1 ? 's' : ''} dans l’ordre : ${lead === 2 ? 'les 2 premiers entrent' : 'le premier entre'} au combat.`,
            `Pick ${p.pick} in order: the first ${lead === 2 ? 'two go' : 'one goes'} out first.`
          )}
        </p>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <div className="mb-2 text-sm font-semibold text-amber-300">{tr('Mon équipe', 'My team')}</div>
            <div className="flex flex-col gap-1">
              {p.mine.map((m, i) => (
                <Mon key={i} m={m} n={order.includes(i) ? order.indexOf(i) : undefined} onClick={p.sent ? undefined : () => toggle(i)} />
              ))}
            </div>
          </div>
          <div>
            <div className="mb-2 text-sm font-semibold text-rose-300">{opponent}</div>
            {p.foe ? (
              <div className="flex flex-col gap-1">
                {p.foe.map((m, i) => (
                  <Mon key={i} m={m} />
                ))}
              </div>
            ) : (
              <div className="text-sm text-slate-500">{tr('Équipe cachée par les règles.', 'Team hidden by the rules.')}</div>
            )}
          </div>
        </div>
        <div className="mt-4 flex items-center justify-end gap-3">
          {p.sent ? (
            <span className="text-sm text-slate-400">{opponent.includes(' & ') ? tr('En attente des autres joueurs…', 'Waiting for the other players…') : tr(`En attente de ${opponent}…`, `Waiting for ${opponent}…`)}</span>
          ) : (
            <>
              <span className="text-sm text-slate-400">{order.length} / {p.pick}</span>
              <button
                type="button"
                tabIndex={-1}
                disabled={order.length !== p.pick}
                onClick={() => arenaBattleOrder(order)}
                className="rounded-xl bg-amber-500 px-4 py-1 text-sm font-semibold text-black disabled:opacity-40"
              >
                {tr('Valider', 'Confirm')}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
