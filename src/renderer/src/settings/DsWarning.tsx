import { useCallback, useEffect, useState } from 'react'
import type { DsRomView } from '@shared/dsRom'
import { tr } from '@shared/lang/tr'
import { needsDsRom, type RandomOptions } from '@shared/randomizer/options'
import { pickRom } from '../LauncherRoms'

// État de la ROM DS facultative, relu à la demande.
export function useDsRom(): { ds: DsRomView | null; refresh: () => void } {
  const [ds, setDs] = useState<DsRomView | null>(null)
  const refresh = useCallback(() => {
    void window.api.getDsRom().then(setDs).catch(() => setDs({ status: 'none', sprites: 'oldest' }))
  }, [])
  useEffect(refresh, [refresh])
  return { ds, refresh }
}

// Bouton « choisir la ROM DS », avec l'erreur éventuelle.
export function AddDsButton({ onDone }: { onDone: () => void }) {
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  return (
    <>
      <button
        type="button"
        tabIndex={-1}
        disabled={busy}
        className="rounded-lg bg-slate-800 px-2 py-1 text-xs hover:bg-slate-700 disabled:opacity-50"
        onClick={() => {
          setBusy(true)
          void pickRom().then((r) => {
            setBusy(false)
            setError(r.notice?.kind === 'error' ? r.notice.text : '')
            onDone()
          })
        }}
      >
        {busy ? tr('Lecture...', 'Reading...') : tr('Ajouter la ROM DS', 'Add the DS ROM')}
      </button>
      {error && <span className="text-xs text-red-400">{error}</span>}
    </>
  )
}

// Avertissement : la partie a des monstres que seule la ROM DS peut montrer, et elle manque sur cet ordinateur.
export default function DsWarning({ random }: { random: RandomOptions | null | undefined }) {
  const { ds, refresh } = useDsRom()
  if (!needsDsRom(random) || !ds || ds.status === 'ok') return null
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-xl border border-amber-500/60 bg-amber-950/30 px-3 py-2 text-sm text-amber-200">
      <span>
        {tr(
          'Cette partie contient des {#Mon} des générations 4 et 5 : sans la ROM DS Blanc 2 ou Noir 2 sur cet ordinateur, ils seront invisibles et sans cri.',
          'This game has {#Mon} from generations 4 and 5: without the White 2 or Black 2 DS ROM on this computer, they will be invisible and silent.'
        )}
      </span>
      <AddDsButton onDone={refresh} />
    </div>
  )
}
