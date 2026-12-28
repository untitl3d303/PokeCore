// Partie multi déjà commencée, rouverte : on regarde un instant qui y joue, puis on entre (avec eux, ou en premier).
import { useRef } from 'react'
import { tr } from '@shared/lang/tr'
import HudFrame from '../ui/HudFrame'
import { useMenuNav } from '../ui/useMenuNav'

export default function OpeningScreen({ names, onBack }: { names: string[]; onBack: () => void }) {
  const ref = useRef<HTMLDivElement>(null)
  useMenuNav(ref, { onBack })
  return (
    <div ref={ref} className="hud-bg relative flex h-full w-full items-center justify-center overflow-hidden bg-slate-950 p-6 text-slate-100">
      <HudFrame />
      <div className="hud-menu relative flex w-full max-w-xl flex-col gap-4 rounded-2xl border-2 border-slate-700 bg-slate-900 p-6 shadow-2xl">
        <h1 className="text-xl font-bold text-[var(--accent)]">{names.length ? tr(`Partie avec ${names.join(', ')}`, `Game with ${names.join(', ')}`) : tr('Partie multi', 'Multiplayer game')}</h1>
        <p className="text-sm text-slate-300">{tr('Ouverture de la partie…', 'Opening the game…')}</p>
        <button type="button" onClick={onBack} className="self-start rounded-xl bg-slate-800 px-4 py-2 text-sm hover:bg-slate-700">
          {tr('← Retour', '← Back')}
        </button>
      </div>
    </div>
  )
}
