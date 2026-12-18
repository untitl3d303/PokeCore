// Tableau du tournoi dans la salle de l'Arène : un tour par colonne, manches gagnées, combat en cours, champion.
import { tr } from '@shared/lang/tr'
import { roundName, type ArenaCup, type CupMatch } from '@shared/arena/bracket'

function Line({ name, wins, win, done }: { name: string | null; wins: number; win: boolean; done: boolean }) {
  return (
    <div className={`flex items-center justify-between gap-2 px-2 py-0.5 ${win ? 'font-bold text-amber-300' : done ? 'text-slate-500 line-through' : 'text-white'}`}>
      <span className="truncate">{name ?? '—'}</span>
      <span className="text-xs">{wins > 0 ? wins : ''}</span>
    </div>
  )
}

function Match({ m, bo3 }: { m: CupMatch; bo3: boolean }) {
  const wa = m.done && m.winner !== null && m.winner === m.a
  const wb = m.done && m.winner !== null && m.winner === m.b
  return (
    <div className={`rounded border text-sm ${m.live ? 'border-amber-400' : 'border-slate-600'} bg-slate-900/80`}>
      <Line name={m.a} wins={bo3 ? m.wins[0] : 0} win={wa} done={m.done && !wa && !!m.a} />
      <div className="border-t border-slate-700" />
      <Line name={m.b} wins={bo3 ? m.wins[1] : 0} win={wb} done={m.done && !wb && !!m.b} />
      {m.live && <div className="bg-amber-500/20 px-2 text-center text-[10px] text-amber-200">{tr('⚔ en cours', '⚔ live')}</div>}
    </div>
  )
}

export default function ArenaBracket({ cup }: { cup: ArenaCup }) {
  return (
    <div className="arena-frame w-full px-3 py-2 text-white">
      {cup.champion && (
        <div className="mb-2 text-center text-lg font-bold text-amber-300">{tr(`🏆 ${cup.champion} remporte le tournoi !`, `🏆 ${cup.champion} wins the cup!`)}</div>
      )}
      <div className="flex gap-2">
        {cup.rounds.map((round, r) => {
          const [fr, en] = roundName(cup, r)
          return (
            <div key={r} className="flex flex-1 flex-col justify-around gap-2">
              <div className="text-center text-xs text-slate-400">{tr(fr, en)}</div>
              {round.map((m, i) => (
                <Match key={i} m={m} bo3={cup.bestOf === 3} />
              ))}
            </div>
          )
        })}
      </div>
    </div>
  )
}
