// Menu de la Pyramide de Combat (à l'étage et au sommet) : « se reposer » et « abandonner », avec les questions de la ROM.
import { useState } from 'react'
import { tr } from '@shared/lang/tr'

export default function PyramidMenu({ info, onRest, onQuit }: { info: { rest: string; quit: string }; onRest: () => void; onQuit: () => void }): React.JSX.Element {
  const [ask, setAsk] = useState<'rest' | 'quit' | null>(null)
  const button = 'hud-key inline-flex items-center gap-1.5 rounded-lg bg-slate-800/80 px-3 py-1 text-sm text-slate-100 hover:bg-slate-700'
  const open = (what: 'rest' | 'quit') => (e: React.MouseEvent<HTMLButtonElement>): void => {
    e.currentTarget.blur()
    setAsk(what)
  }
  return (
    <>
      <button type="button" tabIndex={-1} className={button} onClick={open('rest')}>{tr('Se reposer', 'Rest')}</button>
      <button type="button" tabIndex={-1} className={button} onClick={open('quit')}>{tr('Abandonner', 'Retire')}</button>
      {ask && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60">
          <div className="max-w-md rounded-xl bg-slate-900 p-4 text-slate-100">
            <p className="whitespace-pre-line">{(ask === 'rest' ? info.rest : info.quit).replace(/\\[nlp]/g, '\n')}</p>
            <div className="mt-3 flex justify-end gap-2">
              <button type="button" className={button} onClick={() => { setAsk(null); (ask === 'rest' ? onRest : onQuit)() }}>{tr('Oui', 'Yes')}</button>
              <button type="button" className={button} onClick={() => setAsk(null)}>{tr('Non', 'No')}</button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
