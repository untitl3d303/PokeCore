// L'écran du combat : la scène 3D, les barres de vie, le texte et le choix du tour.
import { useRef, useState } from 'react'
import { tr } from '@shared/lang/tr'
import { useMenuNav } from '../../ui/useMenuNav'
import Commands from './Commands'
import { FieldChip, SideBars } from './Hud'
import { BTN, seg } from './ui'
import { useFight, type FightConfig } from './useFight'

export default function FightScreen({ config, onRematch, onPrep, onQuit }: { config: FightConfig; onRematch(): void; onPrep(): void; onQuit(): void }): React.JSX.Element {
  const root = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const layer = useRef<HTMLDivElement>(null)
  const backRef = useRef<(() => boolean) | null>(null)
  const [asking, setAsking] = useState<'run' | 'quit' | null>(null)
  const fight = useFight(config, canvas, layer)

  useMenuNav(root, {
    priority: 8,
    onBack: () => {
      if (asking) setAsking(null)
      else if (fight.result) onPrep()
      else if (!(fight.request && backRef.current?.())) setAsking('quit')
    },
    onKey: (e) => {
      const n = Number(e.key)
      const move = n >= 1 && n <= 4 ? root.current?.querySelector<HTMLButtonElement>(`[data-move="${n}"]`) : null
      if (move) move.click()
      else if (fight.playing && (e.key === 'Tab' || e.key === 'f' || e.key === 'F')) fight.skip()
      else return false
      return true
    }
  })

  const result = fight.result
  const outcome = !result ? '' : result.winner === 'p1' ? tr('Victoire !', 'You win!') : result.winner === 'p2' ? tr('Défaite', 'You lose') : tr('Combat terminé', 'Battle over')

  return (
    <div ref={root} data-fight className="relative h-full min-h-0 overflow-hidden bg-slate-950 text-slate-100">
      {/* la 3D occupe toute la fenêtre ; tout le reste est posé par-dessus */}
      <div className="absolute inset-0 overflow-hidden">
        <canvas ref={canvas} style={{ width: '100%', height: '100%', display: 'block' }} />
        <div ref={layer} className="pointer-events-none absolute inset-0 overflow-hidden" />
        <div className="pointer-events-none absolute left-3 top-3">
          <SideBars view={fight.view} side="p2" speed={fight.speed} />
        </div>
        <div data-cover className="absolute right-3 top-3 flex gap-1.5">
          {([1, 2] as const).map((s) => (
            <button key={s} type="button" tabIndex={-1} data-nav-skip onClick={() => fight.setSpeed(s)} className={seg(fight.speed === s)}>
              ×{s}
            </button>
          ))}
          <button type="button" tabIndex={-1} data-nav-skip data-skip disabled={!fight.playing} onClick={fight.skip} className={BTN}>
            {tr('Passer (F)', 'Skip (F)')}
          </button>
          <button type="button" tabIndex={-1} data-nav-skip data-quit onClick={() => setAsking('quit')} className={BTN}>
            {tr('Quitter', 'Quit')}
          </button>
        </div>
        <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end gap-3 p-3 max-[880px]:flex-col max-[880px]:items-stretch">
          <div className="flex min-w-0 flex-1 flex-col gap-1.5 max-[880px]:order-2 max-[880px]:flex-none">
            <FieldChip view={fight.view} />
            <div data-cover className="flex min-h-16 flex-col justify-center rounded-2xl bg-slate-950/60 px-5 py-2 backdrop-blur-sm">
              <p data-message className="text-lg font-semibold leading-snug [text-shadow:0_1px_3px_#000]">{fight.message || (fight.request ? tr('À toi de jouer.', 'Your turn.') : '')}</p>
              {fight.error && <p className="mt-1 text-sm text-rose-300">{fight.error}</p>}
            </div>
          </div>
          <div className="flex flex-col items-end gap-2 max-[880px]:contents">
            <div className="max-[880px]:order-1 max-[880px]:self-end">
              <SideBars view={fight.view} side="p1" speed={fight.speed} />
            </div>
            {fight.request && !result && (
              <div data-cover data-commands className="pointer-events-auto h-56 w-[30rem] max-w-full overflow-y-auto overflow-x-hidden rounded-2xl bg-slate-900/80 p-2 backdrop-blur-sm max-[880px]:order-3 max-[880px]:w-full">
                <Commands request={fight.request} view={fight.view} onChoose={fight.choose} onRun={() => setAsking('run')} backRef={backRef} />
              </div>
            )}
          </div>
        </div>
        {fight.loading && !fight.error && (
          <div data-loading className="absolute inset-0 flex items-center justify-center">
            <span className="rounded-2xl bg-slate-900/90 px-5 py-3 text-base font-bold">{fight.loading}</span>
          </div>
        )}
        {result && (
          <div data-end={result.winner ?? 'none'} className="absolute inset-0 flex items-center justify-center bg-black/45">
            <div className="hud-menu flex min-w-80 flex-col gap-3 rounded-2xl border-2 border-slate-600 bg-slate-900 p-5 text-center shadow-2xl">
              <h2 className="text-3xl font-extrabold text-[var(--accent)]">{outcome}</h2>
              <p className="text-sm text-slate-300">{tr(`${fight.view.turn} tour${fight.view.turn > 1 ? 's' : ''}`, `${fight.view.turn} turn${fight.view.turn > 1 ? 's' : ''}`)}</p>
              <button type="button" data-nav-default data-rematch onClick={onRematch} className={BTN}>{tr('Revanche', 'Rematch')}</button>
              <button type="button" onClick={onPrep} className={BTN}>{tr('Changer d’équipe ou de terrain', 'Change team or field')}</button>
              <button type="button" onClick={onQuit} className={BTN}>{tr('Quitter', 'Quit')}</button>
            </div>
          </div>
        )}
        {asking && !result && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/55">
            <div className="hud-menu flex min-w-80 flex-col gap-3 rounded-2xl border-2 border-slate-600 bg-slate-900 p-5 text-center">
              <p className="text-base font-bold">
                {asking === 'run' ? tr('Abandonner ce combat ?', 'Give up this battle?') : tr('Quitter le combat ?', 'Leave the battle?')}
              </p>
              <button
                type="button"
                data-confirm
                onClick={() => {
                  setAsking(null)
                  if (asking === 'quit') onPrep()
                  else fight.choose(fight.request?.canRun ? 'run' : 'forfeit')
                }}
                className={BTN}
              >
                {tr('Oui', 'Yes')}
              </button>
              <button type="button" data-nav-default onClick={() => setAsking(null)} className={BTN}>{tr('Non', 'No')}</button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
