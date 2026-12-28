import { tr } from '@shared/lang/tr'
import { toggleDevMove, useDevMove } from './devMove'
import { toggleDevSpeed, useDevSpeed } from './devSpeed'

// Section du Menu développeur : jeu x2, course x4 et passe-muraille (aussi F4, F6 et F7 dans la fenêtre du jeu).
const btn = 'rounded-lg border-2 bg-slate-800 px-3 py-1 text-sm font-semibold hover:border-slate-500'
const cls = (on: boolean): string => `${btn} ${on ? 'border-amber-400' : 'border-slate-700'}`

export default function DevMovePanel() {
  const m = useDevMove()
  const x2 = useDevSpeed()
  return (
    <section className="rounded-xl bg-slate-900 p-3">
      <h2 className="mb-2 font-semibold text-slate-300">{tr('Vitesse et déplacement', 'Speed and movement')}</h2>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className={cls(x2)} onClick={toggleDevSpeed}>{x2 ? '☑' : '☐'} {tr('Jeu ×2 (F4)', 'Game ×2 (F4)')}</button>
        <button type="button" className={cls(m.fast)} onClick={() => toggleDevMove('fast')}>{m.fast ? '☑' : '☐'} {tr('Course ×4 (F6)', 'Run ×4 (F6)')}</button>
        <button type="button" className={cls(m.noclip)} onClick={() => toggleDevMove('noclip')}>{m.noclip ? '☑' : '☐'} {tr('Traverser tout (F7)', 'Walk through everything (F7)')}</button>
      </div>
      <p className="mt-1 text-xs text-slate-400">{tr('Course ×4 : tiens la touche Courir. Le mode de jeu se change dans Paramètres > Partie.', 'Run ×4: hold the Run key. The game mode is changed in Settings > Game.')}</p>
    </section>
  )
}

// Rappel des touches en bas de l'écran de jeu.
export function DevMoveHint() {
  const m = useDevMove()
  const x2 = useDevSpeed()
  const st = (on: boolean): string => (on ? tr('OUI', 'ON') : tr('non', 'off'))
  return (
    <>
      {' · '}<span className={x2 ? 'text-amber-300' : ''}>{tr(`F4 : jeu ×2 (${st(x2)})`, `F4: game ×2 (${st(x2)})`)}</span>
      {' · '}<span className={m.fast ? 'text-amber-300' : ''}>{tr(`F6 : course ×4 (${st(m.fast)})`, `F6: run ×4 (${st(m.fast)})`)}</span>
      {' · '}<span className={m.noclip ? 'text-amber-300' : ''}>{tr(`F7 : traverser tout (${st(m.noclip)})`, `F7: walk through everything (${st(m.noclip)})`)}</span>
    </>
  )
}
