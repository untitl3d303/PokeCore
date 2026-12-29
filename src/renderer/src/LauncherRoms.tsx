import { useEffect, useState } from 'react'
import { REGIONS, SOON_REGIONS } from '@shared/game'
import { GEN7_PLAYABLE } from '@shared/gen7Gate'
import { HOENN_PLAYABLE } from '@shared/hoennGate'
import type { UltraRomView } from '@shared/ultraRom'
import { SINNOH_PLAYABLE } from '@shared/sinnohGate'
import { JOHTO_PLAYABLE } from '@shared/johtoGate'
import { UNYS_PLAYABLE } from '@shared/unysGate'
import { ROM_STATUS_LABEL, romLanguage, romTitle, type RomEntry, type RomInfo } from '@shared/rom'
import { reloadLang } from './settings/langStore'
import { tr } from '@shared/lang/tr'
import type { DsRomView } from '@shared/dsRom'
import { clearRomCaches } from './game/neighbors'
import RomFolder from './RomFolder'
import ExtractLog from './ExtractLog'

export type Notice = { kind: 'ok' | 'error'; text: string } | null

// Ouvre le sélecteur de fichier et renvoie un message prêt à afficher (ROM acceptée ou refusée). `kind` : un seul type de fichier proposé.
export async function pickRom(kind?: 'gba' | 'ds' | '3ds', run = () => window.api.importRom(kind)): Promise<{ rom?: RomInfo; notice: Notice }> {
  try {
    const result = await run()
    reloadLang() // langue auto : suit la nouvelle ROM
    if (result.status === 'ok') {
      return { rom: result.rom, notice: { kind: 'ok', text: tr('ROM valide : ', 'Valid ROM: ') + `${romTitle(result.rom)}${result.extra ? ' · ' + result.extra : ''}` } }
    }
    if (result.status === 'ds') {
      clearRomCaches()
      return { notice: { kind: 'ok', text: tr(`ROM DS valide : ${result.title}. Les générations 4 et 5 sont disponibles dans le Random.`, `Valid DS ROM: ${result.title}. Generations 4 and 5 are available in Random.`) } }
    }
    if (result.status === '3ds') {
      clearRomCaches()
      return { notice: { kind: 'ok', text: tr(`ROM 3DS valide : ${result.title}. Les combats en 3D sont disponibles.`, `Valid 3DS ROM: ${result.title}. 3D battles are available.`) } }
    }
    if (result.status === 'error') return { notice: { kind: 'error', text: result.message } }
    return { notice: null }
  } catch {
    return { notice: { kind: 'error', text: tr("Erreur inattendue pendant l'import.", 'Unexpected error during import.') } }
  }
}

export function NoticeLine({ notice }: { notice: Notice }) {
  if (!notice) return null
  return <p className={notice.kind === 'ok' ? 'text-sm text-emerald-300' : 'text-sm text-red-400'}>{notice.text}</p>
}

// Une ROM retenue : jeu, langue, code, chemin, état ; bouton Retirer.
export function RomRow({ e, onRemove }: { e: RomEntry; onRemove?: () => void }) {
  const ok = e.status === 'ok'
  const region = REGIONS.find((r) => r.id === e.region)?.name ?? e.region
  return (
    <div className={`flex flex-col gap-1 rounded-xl border-2 px-3 py-2 text-sm ${ok ? 'border-transparent bg-slate-800/60' : 'border-rose-500/70 bg-rose-950/30'}`}>
      <div className="flex items-center gap-2">
        <span className="font-semibold">{romTitle(e.info)}</span>
        <span className="text-xs text-slate-400">({region})</span>
        <span className={`rounded px-2 py-0.5 text-xs ${ok ? 'bg-emerald-500/20 text-emerald-300' : 'bg-rose-500/20 text-rose-300'}`}>
          {ROM_STATUS_LABEL[e.status]}
        </span>
        {onRemove && (
          <button type="button" tabIndex={-1} onClick={onRemove} className="ml-auto rounded-full bg-slate-800 px-3 py-1 text-xs hover:bg-slate-700">
            {tr('Retirer', 'Remove')}
          </button>
        )}
      </div>
      <div className="flex flex-wrap gap-x-3 text-xs text-slate-400">
        <span>{tr('Langue : ', 'Language: ')}{romLanguage(e.info.gameCode)}</span>
        <span>{tr('Code : ', 'Code: ')}{e.info.gameCode}</span>
        <span>{tr('Empreinte : ', 'Fingerprint: ')}{e.info.sha1.slice(0, 8)}</span>
      </div>
      <div className="break-all text-xs text-slate-500">{e.path}</div>
    </div>
  )
}

// Une ROM facultative : DS ou 3DS.
function ExtraRow({ rom, console, onRemove }: { rom: DsRomView | UltraRomView; console: 'DS' | '3DS'; onRemove: () => void }) {
  const ok = rom.status === 'ok'
  return (
    <div className={`flex flex-col gap-1 rounded-xl border-2 px-3 py-2 text-sm ${ok ? 'border-transparent bg-slate-800/60' : 'border-rose-500/70 bg-rose-950/30'}`}>
      <div className="flex items-center gap-2">
        <span className="font-semibold">{rom.title}</span>
        <span className="text-xs text-slate-400">({console})</span>
        <span className={`rounded px-2 py-0.5 text-xs ${ok ? 'bg-emerald-500/20 text-emerald-300' : 'bg-rose-500/20 text-rose-300'}`}>{ROM_STATUS_LABEL[ok ? 'ok' : 'missing']}</span>
        <button type="button" tabIndex={-1} onClick={onRemove} className="ml-auto rounded-full bg-slate-800 px-3 py-1 text-xs hover:bg-slate-700">
          {tr('Retirer', 'Remove')}
        </button>
      </div>
      <div className="break-all text-xs text-slate-500">{rom.path}</div>
    </div>
  )
}

// Panneau « ROM » du lanceur : ROM chargées, retirer, ajouter.
export default function LauncherRoms({ onChange }: { onChange: () => void }) {
  const [entries, setEntries] = useState<RomEntry[] | null>(null)
  const [ds, setDs] = useState<DsRomView | null>(null)
  const [ultra, setUltra] = useState<UltraRomView | null>(null)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<Notice>(null)
  const refresh = (): void => {
    void window.api.getDsRom().then(setDs).catch(() => setDs(null))
    void window.api.getUltraRom().then(setUltra).catch(() => setUltra(null))
    void window.api.romEntries().then(setEntries).catch(() => setEntries([]))
  }
  useEffect(refresh, [])

  async function add(): Promise<void> {
    setBusy(true)
    setNotice(null)
    const r = await pickRom()
    setNotice(r.notice)
    setBusy(false)
    refresh()
    onChange() // ROM DS comprise : les générations du Random en dépendent
  }
  async function remove(e: RomEntry): Promise<void> {
    setEntries(await window.api.removeRom(e.region))
    reloadLang()
    setNotice({ kind: 'ok', text: tr(`${romTitle(e.info)} retirée (le fichier n'est pas supprimé).`, `${romTitle(e.info)} removed (the file is not deleted).`) })
    onChange()
  }

  return (
    <div className="flex flex-col gap-3">
      <RomFolder
        busy={busy}
        onBusy={setBusy}
        onAdd={() => void add()}
        onChange={() => {
          refresh()
          onChange()
        }}
      />
      <ExtractLog busy={busy} />
      <p className="text-xs text-slate-400">
        {HOENN_PLAYABLE
          ? tr(
              "Une ROM par carte (Kanto : Rouge Feu ou Vert Feuille, Hoenn : Émeraude) ; une seule suffit pour jouer. Le jeu lit seulement ton fichier, il n'est jamais copié.",
              'One ROM per region (Kanto: FireRed or LeafGreen, Hoenn: Emerald); a single one is enough to play. The game only reads your file; it is never copied.'
            )
          : tr(
              "Une ROM Rouge Feu ou Vert Feuille. Le jeu lit seulement ton fichier, il n'est jamais copié.",
              'A FireRed or LeafGreen ROM. The game only reads your file; it is never copied.'
            )}
      </p>
      {entries === null && <p className="text-sm text-slate-400">{tr('Chargement…', 'Loading…')}</p>}
      {entries?.length === 0 && <p className="text-sm text-slate-400">{tr('Aucune ROM chargée.', 'No ROM loaded.')}</p>}
      {entries?.map((e) => <RomRow key={e.region} e={e} onRemove={() => void remove(e)} />)}
      {ds && ds.status !== 'none' && <ExtraRow rom={ds} console="DS" onRemove={() => void window.api.removeDsRom().then((v) => {
        clearRomCaches()
        setDs(v)
        onChange()
      })} />}
      {ultra && ultra.status !== 'none' && <ExtraRow rom={ultra} console="3DS" onRemove={() => void window.api.removeUltraRom().then((v) => {
        clearRomCaches()
        setUltra(v)
        onChange()
      })} />}
      {SINNOH_PLAYABLE && (
        <p className="text-xs text-slate-400">
          {tr(
            'Facultatif : la ROM Platine (.nds) ajoute la région de Sinnoh et la génération 4 au Random.',
            'Optional: the Platinum ROM (.nds) adds the Sinnoh region and generation 4 to Random.'
          )}
        </p>
      )}
      {JOHTO_PLAYABLE && (
        <p className="text-xs text-slate-400">
          {tr('Facultatif : la ROM HeartGold (.nds) ajoute la région de Johto (en construction).', 'Optional: the HeartGold ROM (.nds) adds the Johto region (work in progress).')}
        </p>
      )}
      {UNYS_PLAYABLE && (
        <p className="text-xs text-slate-400">
          {tr('Facultatif : la ROM Blanc 2 (.nds) ajoute la région d’Unys (en construction).', 'Optional: the White 2 ROM (.nds) adds the Unova region (work in progress).')}
        </p>
      )}
      {SOON_REGIONS.length > 0 && (
        <p className="text-xs text-sky-300">
          {tr('Bientôt : ', 'Coming soon: ')}
          {SOON_REGIONS.map((r) => `${r.game} (${r.name})`).join(', ')}.
        </p>
      )}
      <p className="text-xs text-slate-400">
        {tr(
          'Facultatif : une ROM DS Blanc 2 ou Noir 2 (.nds) ajoute les {#Mon} des générations 4 et 5 au Random, et ses images animées.',
          'Optional: a White 2 or Black 2 DS ROM (.nds) adds the generation 4 and 5 {#Mon} to Random, with their animated pictures.'
        )}
      </p>
      {GEN7_PLAYABLE && (
        <p className="text-xs text-slate-400">
          {tr(
            'Facultatif : une ROM 3DS Ultra-Soleil ou Ultra-Lune (.3ds) affiche les combats en 3D et ajoute les générations 6 et 7 au Random.',
            'Optional: an Ultra Sun or Ultra Moon 3DS ROM (.3ds) shows battles in 3D and adds generations 6 and 7 to Random.'
          )}
        </p>
      )}
      <NoticeLine notice={notice} />
    </div>
  )
}
