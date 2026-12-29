// « Choisir un dossier » à côté de « Ajouter une ROM » : lecture en cours, puis ce qui a été trouvé, jeu par jeu.
import { useEffect, useState } from 'react'
import { GEN7_PLAYABLE } from '@shared/gen7Gate'
import { HOENN_PLAYABLE } from '@shared/hoennGate'
import { ultraTitle } from '@shared/ultraRom'
import { JOHTO_PLAYABLE } from '@shared/johtoGate'
import { SINNOH_PLAYABLE } from '@shared/sinnohGate'
import { tr } from '@shared/lang/tr'
import { dsTitle } from '@shared/dsRom'
import { romLanguage, romTitle } from '@shared/rom'
import { ROM_SLOTS, type FolderProgress, type FolderReport, type FolderState, type FoundRom, type IgnoredWhy, type RomSlot } from '@shared/romFolder'
import { reloadLang } from './settings/langStore'
import { clearRomCaches } from './game/neighbors'
import { NoticeLine, pickRom, type Notice } from './LauncherRoms'

const slotName = (s: RomSlot): string =>
  ({
    kanto: tr('Kanto : Rouge Feu ou Vert Feuille', 'Kanto: FireRed or LeafGreen'),
    hoenn: tr('Hoenn : Émeraude', 'Hoenn: Emerald'),
    sinnoh: tr('Sinnoh : Platine', 'Sinnoh: Platinum'),
    johto: tr('Johto : HeartGold', 'Johto: HeartGold'),
    ds: tr('Blanc 2 ou Noir 2', 'White 2 or Black 2'),
    ultra: tr('Ultra-Soleil ou Ultra-Lune', 'Ultra Sun or Ultra Moon')
  })[s]

const SHOWN: Record<RomSlot, boolean> = { kanto: true, hoenn: HOENN_PLAYABLE, sinnoh: SINNOH_PLAYABLE, johto: JOHTO_PLAYABLE, ds: true, ultra: GEN7_PLAYABLE }

const why = (w: IgnoredWhy): string =>
  ({
    unsupported: tr('pas gérée', 'not supported'),
    damaged: tr('fichier abîmé', 'damaged file'),
    unreadable: tr('illisible : version non gérée ou fichier abîmé', 'unreadable: unsupported version or damaged file'),
    soon: tr('bientôt', 'coming soon'),
    encrypted: tr('chiffrée : copie déchiffrée nécessaire', 'encrypted: a decrypted copy is needed')
  })[w]

const title = (r: FoundRom): string =>
  r.slot === 'ultra' ? ultraTitle(r.gameCode) : r.slot === 'ds' ? (dsTitle(r.gameCode) ?? r.name) : romTitle({ gameCode: r.gameCode, gameName: r.name })

// La ROM 3DS contient toutes les langues : son code n'en dit aucune.
const language = (r: FoundRom): string => (r.slot === 'ultra' ? tr('plusieurs langues', 'multiple languages') : romLanguage(r.gameCode))

const secondary = 'rounded-xl bg-slate-800 px-4 py-1.5 text-sm font-semibold hover:bg-slate-700 disabled:opacity-50'

interface Props {
  busy: boolean
  onBusy: (busy: boolean) => void
  onAdd: () => void // « Ajouter une ROM » de l'écran
  onChange: () => void // des ROM ont pu changer
}

export default function RomFolder({ busy, onBusy, onAdd, onChange }: Props) {
  const [state, setState] = useState<FolderState>({ folder: null, report: null })
  const [progress, setProgress] = useState<FolderProgress | null>(null)
  const [current, setCurrent] = useState<string[]>([])
  const [notice, setNotice] = useState<Notice>(null)

  const marks = (): void => {
    void Promise.all([window.api.romEntries(), window.api.getDsRom(), window.api.getUltraRom()])
      .then(([l, ds, ultra]) => setCurrent([...l.filter((e) => e.status === 'ok').map((e) => e.path), ...[ds, ultra].flatMap((r) => (r.status === 'ok' && r.path ? [r.path] : []))]))
      .catch(() => undefined)
  }
  useEffect(() => {
    void window.api.romFolder().then(setState).catch(() => undefined)
    return window.api.onRomFolderProgress(setProgress)
  }, [])
  useEffect(marks, [busy, state])

  async function scan(run: () => Promise<FolderState>): Promise<void> {
    onBusy(true)
    setNotice(null)
    setProgress(null)
    try {
      setState(await run())
      clearRomCaches()
      reloadLang()
    } catch {
      setNotice({ kind: 'error', text: tr('Erreur inattendue pendant la lecture du dossier.', 'Unexpected error while reading the folder.') })
    }
    setProgress(null)
    onBusy(false)
    onChange()
  }

  async function take(r: FoundRom): Promise<void> {
    onBusy(true)
    setNotice(null)
    const res = await pickRom(undefined, () => window.api.useFoundRom(r.path))
    setNotice(res.notice)
    onBusy(false)
    onChange()
  }

  const reading = progress && progress.done < progress.total
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" data-nav-default disabled={busy} onClick={() => void scan(window.api.pickRomFolder)} className="rounded-xl bg-[var(--accent)] px-4 py-1.5 text-sm font-semibold text-slate-950 disabled:opacity-50">
          {tr('Choisir un dossier', 'Choose a folder')}
        </button>
        <button type="button" disabled={busy} onClick={onAdd} className={secondary}>
          {tr('Ajouter une ROM', 'Add a ROM')}
        </button>
        {state.folder && (
          <button type="button" disabled={busy} onClick={() => void scan(window.api.rescanRomFolder)} className={secondary}>
            {tr('Relire le dossier', 'Rescan folder')}
          </button>
        )}
      </div>
      {state.folder && <p className="break-all text-xs text-slate-500">{tr('Dossier : ', 'Folder: ')}{state.folder}</p>}
      {reading && (
        <p role="status" className="text-xs text-sky-300">
          {tr('Lecture du dossier : ', 'Reading the folder: ')}{progress.done} / {progress.total}
        </p>
      )}
      {busy && !reading && <p className="text-xs text-slate-400">{tr('Lecture...', 'Reading...')}</p>}
      {state.report && <Report report={state.report} current={current} busy={busy} onTake={(r) => void take(r)} />}
      <NoticeLine notice={notice} />
    </div>
  )
}

function Report({ report, current, busy, onTake }: { report: FolderReport; current: string[]; busy: boolean; onTake: (r: FoundRom) => void }) {
  if (report.gone) return <p className="text-sm text-red-400">{tr('Dossier introuvable.', 'Folder not found.')}</p>
  return (
    <div className="flex flex-col gap-2 rounded-xl border-2 border-slate-700 bg-slate-900 p-3 text-xs">
      <p className="text-sm font-semibold">
        {GEN7_PLAYABLE
          ? tr(`Trouvé dans le dossier (fichiers .gba, .nds et .3ds : ${report.total})`, `Found in the folder (.gba, .nds and .3ds files: ${report.total})`)
          : tr(`Trouvé dans le dossier (fichiers .gba et .nds : ${report.total})`, `Found in the folder (.gba and .nds files: ${report.total})`)}
      </p>
      {ROM_SLOTS.filter((s) => SHOWN[s]).map((slot) => {
        const list = report.found.filter((r) => r.slot === slot)
        return (
          <div key={slot} className="flex flex-col gap-1">
            <span className="font-semibold text-slate-300">
              {slotName(slot)}
              {list.length === 0 && <span className="font-normal text-slate-500"> — {tr('rien trouvé', 'nothing found')}</span>}
            </span>
            {list.map((r) => (
              <div key={r.path} className="flex items-center gap-2" title={r.path}>
                <span className="min-w-0 flex-1 break-all text-slate-400">
                  <span className="text-slate-200">{title(r)}</span> · {language(r)} · {r.path.slice(report.folder.length + 1)}
                </span>
                {current.includes(r.path) ? (
                  <span className="shrink-0 rounded bg-emerald-500/20 px-2 py-0.5 text-emerald-300">✓ {tr('Choisie', 'Selected')}</span>
                ) : (
                  <button type="button" disabled={busy} onClick={() => onTake(r)} className="shrink-0 rounded-full bg-slate-800 px-3 py-1 hover:bg-slate-700 disabled:opacity-50">
                    {tr('Prendre', 'Use')}
                  </button>
                )}
              </div>
            ))}
          </div>
        )
      })}
      {report.ignored.length > 0 && (
        <div className="flex flex-col gap-1">
          <span className="font-semibold text-slate-300">{tr('Non utilisées', 'Not used')}</span>
          {report.ignored.map((r) => (
            <span key={r.path} title={r.path} className="break-all text-slate-500">
              {r.path.slice(report.folder.length + 1)} — {why(r.why)}
            </span>
          ))}
        </div>
      )}
      {report.truncated && <p className="text-amber-300">{tr('Dossier très grand : tout n’a pas été regardé.', 'Very large folder: not everything was scanned.')}</p>}
    </div>
  )
}
