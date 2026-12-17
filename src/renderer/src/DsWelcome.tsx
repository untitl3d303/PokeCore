import { useEffect, useState } from 'react'
import { APP_NAME } from '@shared/constants'
import { tr } from '@shared/lang/tr'
import { NoticeLine, pickRom, type Notice } from './LauncherRoms'
import { useDsRom } from './settings/DsWarning'
import HudFrame from './ui/HudFrame'

// Version 0.5 : la ROM DS Blanc 2 / Noir 2 est demandée une fois à chaque joueur (nouveau ou non).
// « Plus tard » ne la redemande pas : elle s'ajoute ensuite dans les réglages.
const ASKED_KEY = 'pokecoop-ds-asked'

export function isDsAsked(): boolean {
  try {
    return localStorage.getItem(ASKED_KEY) === '1'
  } catch {
    return true
  }
}

function markDsAsked(): void {
  try {
    localStorage.setItem(ASKED_KEY, '1')
  } catch {
    // stockage indisponible
  }
}

export default function DsWelcome({ onDone }: { onDone: () => void }) {
  const { ds, refresh } = useDsRom()
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<Notice>(null)
  const done = (): void => {
    markDsAsked()
    onDone()
  }
  // ROM DS là (déjà retenue ou juste choisie) : plus jamais redemandée, même si le jeu est fermé sans « Continuer ».
  useEffect(() => {
    if (ds?.status !== 'ok') return
    markDsAsked()
    if (!notice) onDone()
  }, [ds]) // eslint-disable-line react-hooks/exhaustive-deps

  async function choose(): Promise<void> {
    setBusy(true)
    setNotice(null)
    const r = await pickRom()
    setBusy(false)
    setNotice(r.notice)
    refresh()
  }

  if (!ds) return <div className="h-full w-full bg-slate-900" />
  const ok = ds.status === 'ok'
  return (
    <div className="hud-bg relative flex h-full w-full items-center justify-center overflow-hidden bg-slate-900 p-6 text-slate-100">
      <HudFrame />
      <div className="hud-menu relative flex w-full max-w-xl flex-col gap-4 rounded-2xl border-2 border-slate-700 bg-slate-950/60 p-6">
        <h1 className="text-xl font-semibold tracking-wide text-[var(--accent)]">{tr(`${APP_NAME} 0.5 : nouveautés Blanc 2`, `${APP_NAME} 0.5: White 2 update`)}</h1>
        <p className="text-sm text-slate-300">
          {tr('Le jeu peut maintenant utiliser ta ROM ', 'The game can now use your ')}
          <strong>{tr('{#Mon} Blanc 2 ou Noir 2', '{#Mon} White 2 or Black 2')}</strong>
          {tr(
            ' (fichier .nds) : {#Mon} animés et avec leur ombre, animations d’attaque et décors de combat en 3D, et les {#Mon} des générations 4 et 5. Comme pour la ROM GBA, elle reste chez toi et n’est jamais copiée.',
            ' ROM (.nds file): animated {#Mon} with their shadow, move animations and 3D battle scenery, and the {#Mon} of generations 4 and 5. Like the GBA ROM, it stays on your computer and is never copied.'
          )}
        </p>
        <p className="text-xs text-slate-400">
          {tr(
            'Les images Blanc 2 sont utilisées par défaut. Pour revenir aux images GBA : Réglages, « Images des {#Mon} ». Sans ROM DS, le jeu reste en images GBA.',
            'White 2 pictures are used by default. To go back to GBA pictures: Settings, “{#Mon} pictures”. Without a DS ROM, the game keeps GBA pictures.'
          )}
        </p>
        <div className="flex items-center gap-3">
          {ok ? (
            <button type="button" onClick={done} className="rounded-xl bg-[var(--accent)] px-6 py-2 text-sm font-semibold text-slate-950">
              {tr('Continuer', 'Continue')}
            </button>
          ) : (
            <>
              <button
                type="button"
                disabled={busy}
                onClick={() => void choose()}
                className="rounded-xl bg-[var(--accent)] px-6 py-2 text-sm font-semibold text-slate-950 disabled:opacity-50"
              >
                {busy ? tr('Lecture...', 'Reading...') : tr('Choisir ma ROM DS', 'Choose my DS ROM')}
              </button>
              <button type="button" onClick={done} className="rounded-xl bg-slate-800 px-4 py-2 text-sm hover:bg-slate-700">
                {tr('Plus tard', 'Later')}
              </button>
            </>
          )}
        </div>
        <NoticeLine notice={notice} />
      </div>
    </div>
  )
}
