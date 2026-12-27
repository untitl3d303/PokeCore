import { useRef, useState } from 'react'
import { APP_NAME } from '@shared/constants'
import type { RomEntry } from '@shared/rom'
import { canPlayRegion, romNeeded } from '@shared/romKinds'
import { REGIONS } from '@shared/game'
import { SINNOH_PLAYABLE } from '@shared/sinnohGate'
import { JOHTO_PLAYABLE } from '@shared/johtoGate'
import { UNYS_PLAYABLE } from '@shared/unysGate'
import { NoticeLine, RomRow, pickRom, type Notice } from './LauncherRoms'
import { tr } from '@shared/lang/tr'
import HudFrame from './ui/HudFrame'
import ExtractLog from './ExtractLog'
import RomFolder from './RomFolder'
import { useMenuNav } from './ui/useMenuNav'

// Premier lancement (ou ROM disparue / modifiée) : on demande la ROM avant d'ouvrir le lanceur.
export default function RomWelcome({ broken, onDone }: { broken: RomEntry[]; onDone: () => void }) {
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<Notice>(null)

  const [playable, setPlayable] = useState(false) // après la lecture d'un dossier : le compte rendu reste affiché
  const rootRef = useRef<HTMLDivElement>(null)
  useMenuNav(rootRef)

  async function scanned(): Promise<void> {
    const roms = await window.api.listRoms()
    setPlayable(REGIONS.some((r) => canPlayRegion(roms, r.id)))
  }

  async function choose(): Promise<void> {
    setBusy(true)
    setNotice(null)
    const r = await pickRom()
    const ok = r.rom ? canPlayRegion(await window.api.listRoms(), r.rom.region) : false
    setBusy(false)
    if (ok) onDone()
    else setNotice(r.rom ? { kind: 'error', text: romNeeded(r.rom.region) } : r.notice)
  }

  return (
    <div ref={rootRef} className="hud-bg relative flex h-full w-full items-center justify-center overflow-hidden bg-slate-900 p-6 text-slate-100">
      <HudFrame />
      <div className="hud-menu relative flex max-h-full w-full max-w-xl flex-col gap-4 overflow-y-auto rounded-2xl border-2 border-slate-700 bg-slate-950/60 p-6">
        <h1 className="text-xl font-semibold tracking-wide text-[var(--accent)]">{APP_NAME}</h1>
        {broken.length === 0 || playable ? (
          <p className="text-sm text-slate-300">
            {tr('Bienvenue ! Pour jouer, choisis une ROM de ', 'Welcome! To play, pick a ROM of ')}
            <strong>
              {SINNOH_PLAYABLE
                ? tr('{#Mon} Rouge Feu, Vert Feuille, Émeraude ou Platine', '{#Mon} FireRed, LeafGreen, Emerald or Platinum')
                : tr('{#Mon} Rouge Feu, Vert Feuille ou Émeraude', '{#Mon} FireRed, LeafGreen or Emerald')}
            </strong>
            {SINNOH_PLAYABLE ? tr(' (fichier .gba, ou .nds pour Platine).', ' (.gba file, or .nds for Platinum).') : tr(' (fichier .gba).', ' (.gba file).')}
            {tr(
              " Une seule suffit. Images, sons et histoire sont lus dans ce fichier : il reste chez toi et n'est jamais copié.",
              ' One is enough. Images, sounds and story are read from that file: it stays on your computer and is never copied.'
            )}
          </p>
        ) : (
          <>
            <p className="text-sm text-slate-300">{tr("Ta ROM n'est plus utilisable. Choisis-la de nouveau.", 'Your ROM can no longer be used. Pick it again.')}</p>
            {broken.map((e) => (
              <RomRow key={e.region} e={e} />
            ))}
          </>
        )}
        <p className="text-xs text-slate-400">
          {tr(
            'Acceptées : Rouge Feu FR/USA (BPRF, BPRE) ou Vert Feuille FR/USA (BPGF, BPGE) pour Kanto, Émeraude FR/USA (BPEF, BPEE) pour Hoenn.',
            'Accepted: FireRed FR/USA (BPRF, BPRE) or LeafGreen FR/USA (BPGF, BPGE) for Kanto, Emerald FR/USA (BPEF, BPEE) for Hoenn.'
          )}
          {SINNOH_PLAYABLE && tr(' Platine (codes CPU…) pour Sinnoh.', ' Platinum (codes CPU…) for Sinnoh.')}
          {JOHTO_PLAYABLE && tr(' HeartGold ou SoulSilver (IPK…, IPG…) pour Johto.', ' HeartGold or SoulSilver (IPK…, IPG…) for Johto.')}
          {UNYS_PLAYABLE && tr(' Blanc 2 (IRD…) pour Unys.', ' White 2 (IRD…) for Unova.')}
        </p>
        <RomFolder busy={busy} onBusy={setBusy} onAdd={() => void choose()} onChange={() => void scanned()} />
        <div className="flex items-center gap-3">
          <button
            type="button"
            disabled={busy}
            onClick={onDone}
            className={`rounded-xl px-6 py-2 text-sm font-semibold disabled:opacity-40 ${playable ? 'bg-[var(--accent)] text-slate-950' : 'bg-slate-800 hover:bg-slate-700'}`}
          >
            {playable ? tr('Continuer', 'Continue') : tr('Plus tard', 'Later')}
          </button>
        </div>
        <ExtractLog busy={busy} />
        <NoticeLine notice={notice} />
      </div>
    </div>
  )
}
