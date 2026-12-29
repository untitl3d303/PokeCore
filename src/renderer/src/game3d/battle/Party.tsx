// L'équipe pendant le combat : changement voulu ou imposé après un K.O.
import type { Mon7 } from '@shared/battle7Types'
import { tr } from '@shared/lang/tr'
import { BTN, statusChip } from './ui'

export default function Party({ title, team, allowed, onPick, onBack }: { title: string; team: Mon7[]; allowed: string[]; onPick(uid: string): void; onBack: (() => void) | null }): React.JSX.Element {
  return (
    <div data-party={onBack ? 'choice' : 'forced'} className="flex h-full flex-col justify-center gap-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-bold text-slate-200">{title}</span>
        {onBack && (
          <button type="button" onClick={onBack} className={`${BTN} py-0.5`}>
            {tr('Retour', 'Back')}
          </button>
        )}
      </div>
      <div className="grid grid-cols-2 gap-1.5">
        {team.map((m) => {
          const part = m.maxHp ? m.hp / m.maxHp : 0
          const chip = statusChip(m.status)
          return (
            <button key={m.uid} type="button" data-switch={allowed.includes(m.uid) ? m.uid : undefined} disabled={!allowed.includes(m.uid)} onClick={() => onPick(m.uid)} className={`${BTN} flex flex-col items-stretch gap-0.5 py-1 text-left`}>
              <span className="flex items-baseline gap-1">
                <span className="truncate">{m.name}</span>
                {chip && <span className="rounded px-1 text-[10px] text-white" style={{ background: chip.color }}>{chip.text}</span>}
                {m.hp <= 0 && <span className="text-[10px] text-rose-300">{tr('K.O.', 'KO')}</span>}
                <span className="ml-auto text-[11px] tabular-nums text-slate-400">{m.hp}/{m.maxHp}</span>
              </span>
              <span className="h-1.5 overflow-hidden rounded-full bg-slate-700">
                <span className="block h-full" style={{ width: `${part * 100}%`, background: part > 0.5 ? '#4ade80' : part > 0.2 ? '#facc15' : '#f87171' }} />
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
