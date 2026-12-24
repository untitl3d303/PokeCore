import { useState } from 'react'
import { APP_NAME } from '@shared/constants'
import type { RomEntry } from '@shared/rom'
import { canPlayRegion, romNeeded } from '@shared/romKinds'
import { SINNOH_PLAYABLE } from '@shared/sinnohGate'
import { JOHTO_PLAYABLE } from '@shared/johtoGate'
import { NoticeLine, RomRow, pickRom, type Notice } from './LauncherRoms'
import { tr } from '@shared/lang/tr'
import HudFrame from './ui/HudFrame'
import ExtractLog from './ExtractLog'

// Premier lancement (ou ROM disparue / modifiée) : on demande la ROM avant d'ouvrir le lanceur.
export default function RomWelcome({ broken, onDone }: { broken: RomEntry[]; onDone: () => void }) {
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<Notice>(null)

  async function choose(): Promise<void> {
    setBusy(true)
    setNotice(null)
    const r = await pickRom()
    const playable = r.rom ? canPlayRegion(await window.api.listRoms(), r.rom.region) : false
    setBusy(false)
    if (playable) onDone()
    else setNotice(r.rom ? { kind: 'error', text: romNeeded(r.rom.region) } : r.notice)
  }

  return (
    <div className="hud-bg relative flex h-full w-full items-center justify-center overflow-hidden bg-slate-900 p-6 text-slate-100">
      <HudFrame />
      <div className="hud-menu relative flex w-full max-w-xl flex-col gap-4 rounded-2xl border-2 border-slate-700 bg-slate-950/60 p-6">
        <h1 className="text-xl font-semibold tracking-wide text-[var(--accent)]">{APP_NAME}</h1>
        {broken.length === 0 ? (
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
          {SINNOH_PLAYABLE && tr(' Platine FR (CPUF) pour Sinnoh.', ' Platinum FR (CPUF) for Sinnoh.')}
          {JOHTO_PLAYABLE && tr(' HeartGold FR (IPKF) pour Johto.', ' HeartGold FR (IPKF) for Johto.')}
        </p>
        <div className="flex items-center gap-3">
          <button
            type="button"
            disabled={busy}
            onClick={() => void choose()}
            className="rounded-xl bg-[var(--accent)] px-6 py-2 text-sm font-semibold text-slate-950 disabled:opacity-50"
          >
            {busy ? tr('Lecture...', 'Reading...') : tr('Choisir ma ROM', 'Choose my ROM')}
          </button>
          <button type="button" onClick={onDone} className="rounded-xl bg-slate-800 px-4 py-2 text-sm hover:bg-slate-700">
            {tr('Plus tard', 'Later')}
          </button>
        </div>
        <ExtractLog busy={busy} />
        <NoticeLine notice={notice} />
      </div>
    </div>
  )
}
