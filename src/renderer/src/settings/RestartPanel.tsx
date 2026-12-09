import { useEffect, useState } from 'react'
import { MAX_SEED, newSeed } from '@shared/randomizer/options'
import { tr } from '@shared/lang/tr'

// Recommencer la run (solo ou multi) : nouvelle histoire, mêmes règles, graine gardée / tirée au hasard / choisie.
// La partie en cours n'est pas effacée : son dernier état sauvegardé reste dans la liste des sauvegardes.
export type RestartFn = (seed: number | null) => Promise<void> // null = garder la graine (ou pas de Random)

interface Props {
  onRestart: RestartFn
  compact?: boolean // écran de défaite : pas de cadre ni de longue explication
}

type Pick = 'keep' | 'new' | 'typed'

export default function RestartPanel({ onRestart, compact = false }: Props) {
  const [seed, setSeed] = useState<number | null>(null) // graine actuelle (null = pas de Random)
  const [pick, setPick] = useState<Pick>('keep')
  const [typed, setTyped] = useState('')
  const [confirm, setConfirm] = useState(false)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    void Promise.all([window.api.getSaveStatus(), window.api.getRun()]).then(([st, run]) => setSeed((st.introDone ? st.random : run.random)?.seed ?? null))
  }, [])

  const typedSeed = Number(typed)
  const typedOk = Number.isInteger(typedSeed) && typedSeed >= 1 && typedSeed <= MAX_SEED
  const chosen = (): number | null => (seed === null || pick === 'keep' ? null : pick === 'new' ? newSeed() : typedSeed)
  const go = async (): Promise<void> => {
    if (busy || (pick === 'typed' && !typedOk && seed !== null)) return
    setBusy(true)
    try {
      await onRestart(chosen())
    } finally {
      setBusy(false)
      setConfirm(false)
    }
  }

  const radio = (p: Pick, label: string) => (
    <label className="flex cursor-pointer items-center gap-2 text-sm">
      <input type="radio" tabIndex={-1} checked={pick === p} onChange={() => setPick(p)} className="accent-[var(--accent)]" />
      {label}
    </label>
  )
  const btn = 'rounded-xl px-4 py-1.5 text-sm font-semibold'

  return (
    <div className={compact ? 'flex flex-col items-center gap-3' : 'mt-4 flex flex-col gap-3 rounded-xl border border-slate-700 bg-slate-950/40 p-3'}>
      {!compact && (
        <div>
          <h4 className="text-sm font-semibold">{tr('Recommencer la run', 'Restart the run')}</h4>
          <p className="text-xs text-slate-400">
            {tr(
              'Nouvelle histoire depuis le début, avec les règles ci-dessus (en multi : tu restes avec tes amis). Ta partie actuelle reste dans la liste des sauvegardes.',
              'A new story from the start, with the rules above (in multiplayer: you stay with your friends). Your current game stays in the save list.'
            )}
          </p>
        </div>
      )}
      {seed !== null && (
        <div className={`flex flex-col gap-1 ${compact ? 'items-start rounded-xl bg-slate-900/80 p-3' : ''}`}>
          <span className="text-xs text-slate-400">{tr(`Graine du Random (actuelle : ${seed})`, `Random seed (current: ${seed})`)}</span>
          {radio('keep', tr('Garder la même graine (même monde)', 'Keep the same seed (same world)'))}
          {radio('new', tr('Nouvelle graine au hasard', 'New random seed'))}
          <div className="flex items-center gap-2">
            {radio('typed', tr('Choisir la graine :', 'Choose the seed:'))}
            <input
              type="number"
              min={1}
              max={MAX_SEED}
              tabIndex={-1}
              value={typed}
              onFocus={() => setPick('typed')}
              onChange={(e) => setTyped(e.target.value)}
              className={`w-36 rounded-lg bg-slate-800 px-2 py-1 text-slate-100 ${pick === 'typed' && !typedOk ? 'ring-1 ring-red-400' : ''}`}
            />
          </div>
        </div>
      )}
      {!confirm ? (
        <button type="button" tabIndex={-1} disabled={busy} onClick={(e) => { e.currentTarget.blur(); setConfirm(true) }} className={`${btn} bg-[var(--accent)] text-slate-950 hover:brightness-110`}>
          {tr('↻ Recommencer', '↻ Restart')}
        </button>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm text-amber-300">{tr('Abandonner la partie en cours et recommencer ?', 'Abandon the current game and restart?')}</span>
          <button type="button" tabIndex={-1} disabled={busy || (seed !== null && pick === 'typed' && !typedOk)} onClick={(e) => { e.currentTarget.blur(); void go() }} className={`${btn} bg-red-600 text-white hover:bg-red-500 disabled:opacity-50`}>
            {tr('Oui, recommencer', 'Yes, restart')}
          </button>
          <button type="button" tabIndex={-1} onClick={(e) => { e.currentTarget.blur(); setConfirm(false) }} className={`${btn} bg-slate-700 hover:bg-slate-600`}>
            {tr('Non', 'No')}
          </button>
        </div>
      )}
    </div>
  )
}
