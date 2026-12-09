import { tr } from '@shared/lang/tr'
import RestartPanel, { type RestartFn } from '../settings/RestartPanel'

// Partie perdue (Nuzlocke / Mode K.O.) : toute l'équipe est morte. Recommencer (graine au choix), regarder les autres (coop) ou quitter.
export default function GameOverScreen({ onExit, onSpectate, onRestart }: { onExit: () => void; onSpectate?: () => void; onRestart?: RestartFn }) {
  const btn = 'rounded-xl bg-slate-800 px-6 py-2 font-semibold hover:bg-slate-700'
  return (
    <div className="absolute inset-0 z-50 flex flex-col items-center justify-center gap-6 bg-black/90 text-slate-100">
      <h1 className="text-6xl font-black tracking-widest text-red-500">GAME OVER</h1>
      <p className="max-w-md text-center text-slate-300">
        {onSpectate
          ? tr('Toute ton équipe est morte. Ta run est terminée : tu peux regarder les autres joueurs.', 'Your whole team has fainted. Your run is over: you can watch the other players.')
          : tr('Toute ton équipe est morte. Ta run est terminée.', 'Your whole team has fainted. Your run is over.')}
      </p>
      {onRestart && <RestartPanel onRestart={onRestart} compact />}
      <div className="flex gap-3">
        {onSpectate && (
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur()
              onSpectate()
            }}
            className="rounded-xl bg-[var(--accent)] px-6 py-2 font-semibold text-slate-950"
          >
            {tr('👁 Mode spectateur', '👁 Spectator mode')}
          </button>
        )}
        <button
          type="button"
          tabIndex={-1}
          onClick={(e) => {
            e.currentTarget.blur()
            onExit()
          }}
          className={btn}
        >
          {tr('Retour au menu', 'Back to menu')}
        </button>
      </div>
    </div>
  )
}
