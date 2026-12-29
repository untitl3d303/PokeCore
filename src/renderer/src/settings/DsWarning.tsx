import { useCallback, useEffect, useState } from 'react'
import type { RomList } from '@shared/api'
import type { DsRomView } from '@shared/dsRom'
import { tr } from '@shared/lang/tr'
import type { RandomOptions } from '@shared/randomizer/options'
import { genBlock, genCap } from '@shared/randomizer/gens'
import { pickRom } from '../LauncherRoms'

// État de la ROM DS facultative, relu à la demande.
export function useDsRom(): { ds: DsRomView | null; refresh: () => void } {
  const [ds, setDs] = useState<DsRomView | null>(null)
  const refresh = useCallback(() => {
    void window.api.getDsRom().then(setDs).catch(() => setDs({ status: 'none', sprites: 'ds' }))
  }, [])
  useEffect(refresh, [refresh])
  return { ds, refresh }
}

/** ce que la ROM DS et Ultra-Soleil ajoutent, dans l'ordre de genCap */
export const dsCaps = (ds: DsRomView | null | undefined): [boolean, boolean] => [ds?.status === 'ok', ds?.usum === true]

export async function readGenCap(): Promise<number> {
  const [roms, ds] = await Promise.all([window.api.listRoms().catch(() => ({})), window.api.getDsRom().catch(() => null)])
  return genCap(roms, ...dsCaps(ds))
}

// Dernière génération dont les ROM présentes donnent les images ; null tant que les ROM ne sont pas lues.
export function useGenCap(): { cap: number | null; ds: DsRomView | null; roms: RomList | null; refresh: () => void } {
  const { ds, refresh: refreshDs } = useDsRom()
  const [roms, setRoms] = useState<RomList | null>(null)
  const refreshRoms = useCallback(() => {
    void window.api.listRoms().then(setRoms).catch(() => setRoms({}))
  }, [])
  useEffect(refreshRoms, [refreshRoms])
  const refresh = useCallback(() => {
    refreshDs()
    refreshRoms()
  }, [refreshDs, refreshRoms])
  return { cap: ds && roms ? genCap(roms, ...dsCaps(ds)) : null, ds, roms, refresh }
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

// Avertissement : la partie a des monstres qu'aucune ROM de cet ordinateur ne peut montrer. On ne la lance pas.
export default function DsWarning({ random, onDone }: { random: RandomOptions | null | undefined; onDone?: () => void }) {
  const { cap, ds, refresh } = useGenCap()
  const why = cap === null ? null : genBlock(random, cap)
  if (!why) return null
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-xl border border-amber-500/60 bg-amber-950/30 px-3 py-2 text-sm text-amber-200">
      <span>{why}</span>
      {ds?.status !== 'ok' && <AddDsButton
        onDone={() => {
          refresh()
          onDone?.()
        }}
      />}
    </div>
  )
}
