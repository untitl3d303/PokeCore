// Mode spectateur (run finie en Mode K.O.) : bandeau en haut, choix du joueur regardé (◀ ▶ ou flèches), quitter.
import { useEffect } from 'react'
import { tr } from '@shared/lang/tr'

interface Props {
  players: string[] // joueurs encore en jeu
  watch: string | null
  onWatch: (name: string) => void
  onExit: () => void
}

export default function SpectatorBar({ players, watch, onWatch, onExit }: Props) {
  const i = watch ? players.indexOf(watch) : -1
  const step = (d: number): void => {
    if (players.length === 0) return
    onWatch(players[(Math.max(0, i) + d + players.length) % players.length])
  }
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.target instanceof HTMLInputElement) return
      if (e.key === 'ArrowLeft') step(-1)
      else if (e.key === 'ArrowRight') step(1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })
  const btn = 'rounded-lg bg-white/10 px-2 py-0.5 font-bold hover:bg-white/25'
  return (
    <div className="absolute left-1/2 top-3 z-[26] flex -translate-x-1/2 items-center gap-3 rounded-xl bg-black/60 px-4 py-2 text-sm text-white">
      <span className="font-semibold text-red-400">{tr('👁 Spectateur', '👁 Spectator')}</span>
      {players.length === 0 ? (
        <span className="text-white/70">{tr('Plus personne à regarder.', 'Nobody left to watch.')}</span>
      ) : (
        <>
          <button type="button" tabIndex={-1} className={btn} onClick={(e) => { e.currentTarget.blur(); step(-1) }}>◀</button>
          <span>
            {tr('Tu regardes', 'Watching')} <b>{watch ?? '…'}</b>
          </span>
          <button type="button" tabIndex={-1} className={btn} onClick={(e) => { e.currentTarget.blur(); step(1) }}>▶</button>
        </>
      )}
      <button type="button" tabIndex={-1} className={btn} onClick={(e) => { e.currentTarget.blur(); onExit() }}>
        {tr('Quitter', 'Leave')}
      </button>
    </div>
  )
}
