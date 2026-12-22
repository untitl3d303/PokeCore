import { useState } from 'react'
import { APP_NAME } from '@shared/constants'
import type { RomEntry } from '@shared/rom'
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
    setBusy(false)
    if (r.rom && r.rom.region !== 'sinnoh') onDone() // la ROM Platine ne suffit pas : il faut aussi une ROM GBA
    else setNotice(r.notice)
  }

  return (
    <div className="hud-bg relative flex h-full w-full items-center justify-center overflow-hidden bg-slate-900 p-6 text-slate-100">
      <HudFrame />
      <div className="hud-menu relative flex w-full max-w-xl flex-col gap-4 rounded-2xl border-2 border-slate-700 bg-slate-950/60 p-6">
        <h1 className="text-xl font-semibold tracking-wide text-[var(--accent)]">{APP_NAME}</h1>
        {broken.length === 0 ? (
          <p className="text-sm text-slate-300">
            {tr('Bienvenue ! Pour jouer, choisis ta ROM de ', 'Welcome! To play, pick your ROM of ')}
            <strong>{tr('{#Mon} Rouge Feu ou Vert Feuille', '{#Mon} FireRed or LeafGreen')}</strong>
            {tr(
              " (fichier .gba). Images, sons et histoire sont lus dans ce fichier : il reste chez toi et n'est jamais copié.",
              ' (.gba file). Images, sounds and story are read from that file: it stays on your computer and is never copied.'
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
            'Acceptées : Rouge Feu FR/USA (BPRF, BPRE) ou Vert Feuille FR/USA (BPGF, BPGE). Émeraude FR/USA (BPEF, BPEE) pour Hoenn.',
            'Accepted: FireRed FR/USA (BPRF, BPRE) or LeafGreen FR/USA (BPGF, BPGE). Emerald FR/USA (BPEF, BPEE) for Hoenn.'
          )}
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
