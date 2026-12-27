import { useEffect, useRef, useState } from 'react'
import { APP_NAME } from '@shared/constants'
import { HOENN_PLAYABLE } from '@shared/hoennGate'
import { tr } from '@shared/lang/tr'
import { missingRoms, type RomKind } from '@shared/romKinds'
import RomStep from './RomStep'
import HudFrame from './ui/HudFrame'
import { useMenuNav } from './ui/useMenuNav'

// Version 0.7 : Émeraude est jouable. À l'ouverture du lanceur, on demande une fois à ceux qui jouaient déjà les ROM
// qui leur manquent, et seulement celles-là (Émeraude, Blanc 2, ou les deux). « Plus tard » ne redemande pas.
const ASKED_KEY = 'pokecoop-roms-asked'
const ASKED = '0.7'

export function isRomsAsked(): boolean {
  try {
    return localStorage.getItem(ASKED_KEY) === ASKED
  } catch {
    return true
  }
}

export function markRomsAsked(): void {
  try {
    localStorage.setItem(ASKED_KEY, ASKED)
  } catch {
    // stockage indisponible
  }
}

export default function RomsWelcome({ onDone }: { onDone: () => void }) {
  const [missing, setMissing] = useState<RomKind[] | null>(null) // figé à l'ouverture : une ROM choisie reste affichée avec sa coche
  const [left, setLeft] = useState<RomKind[]>([])
  const [busy, setBusy] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  useMenuNav(rootRef)
  const done = (): void => {
    markRomsAsked()
    onDone()
  }
  const check = async (): Promise<RomKind[]> => {
    const [gba, ds] = await Promise.all([window.api.romEntries().catch(() => []), window.api.getDsRom().catch(() => null)])
    return missingRoms(gba, ds?.status === 'ok', HOENN_PLAYABLE)
  }
  useEffect(() => {
    void check().then((l) => {
      if (l.length === 0) return done()
      setMissing(l)
      setLeft(l)
    })
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  if (!missing) return <div ref={rootRef} className="h-full w-full bg-slate-900" />
  const complete = left.length === 0
  return (
    <div ref={rootRef} className="hud-bg relative flex h-full w-full items-center justify-center overflow-hidden bg-slate-900 p-6 text-slate-100">
      <HudFrame />
      <div className="hud-menu relative flex max-h-full w-full max-w-xl flex-col gap-4 overflow-y-auto rounded-2xl border-2 border-slate-700 bg-slate-950/60 p-6">
        <h1 className="text-xl font-semibold tracking-wide text-[var(--accent)]">
          {missing.includes('hoenn') ? tr(`${APP_NAME} 0.7 : Hoenn est arrivé`, `${APP_NAME} 0.7: Hoenn is here`) : tr('D’autres ROM à ajouter', 'More ROMs to add')}
        </h1>
        <p className="text-sm text-slate-300">
          {missing.length > 1
            ? tr('Facultatif : ajoute les ROM qui te manquent pour tout débloquer.', 'Optional: add the ROMs you are missing to unlock everything.')
            : tr('Facultatif : ajoute la ROM qui te manque pour tout débloquer.', 'Optional: add the ROM you are missing to unlock everything.')}
        </p>
        <RomStep only={missing} onOk={() => void check().then(setLeft)} onBusy={setBusy} />
        <div className="flex items-center gap-3">
          <button
            type="button"
            disabled={busy}
            onClick={done}
            className={`rounded-xl px-6 py-2 text-sm font-semibold disabled:opacity-40 ${complete ? 'bg-[var(--accent)] text-slate-950' : 'bg-slate-800 hover:bg-slate-700'}`}
          >
            {complete ? tr('Continuer', 'Continue') : tr('Plus tard', 'Later')}
          </button>
          {!complete && <span className="text-xs text-slate-400">{tr('Tu pourras les ajouter avec le bouton ROM du lanceur.', 'You can add them later with the ROM button in the launcher.')}</span>}
        </div>
      </div>
    </div>
  )
}
