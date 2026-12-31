import { useEffect, useState, type ReactNode } from 'react'
import { romTitle, type RomEntry } from '@shared/rom'
import { canPlayRegion, type RomKind } from '@shared/romKinds'
import { REGIONS, SOON_REGIONS } from '@shared/game'
import { SoonTag } from './ui/SoonRegion'
import { GEN7_PLAYABLE } from '@shared/gen7Gate'
import { HOENN_PLAYABLE } from '@shared/hoennGate'
import type { UltraRomView } from '@shared/ultraRom'
import { SINNOH_PLAYABLE } from '@shared/sinnohGate'
import { JOHTO_PLAYABLE } from '@shared/johtoGate'
import { UNYS_PLAYABLE } from '@shared/unysGate'
import { tr } from '@shared/lang/tr'
import ExtractLog from './ExtractLog'
import RomFolder from './RomFolder'
import { NoticeLine, pickRom, type Notice } from './LauncherRoms'
import { useDsRom } from './settings/DsWarning'

interface RomCardProps {
  title: string
  tag?: string
  visual?: boolean // pancarte « Combat visuel » : cette ROM change l'image des combats
  picked?: string // titre de la ROM déjà choisie
  busy: boolean
  onPick: () => void
  children: ReactNode
}

function RomCard({ title, tag, visual, picked, busy, onPick, children }: RomCardProps) {
  return (
    <div className={`flex flex-col gap-2 rounded-xl border-2 p-3 ${picked ? 'border-emerald-500/60 bg-emerald-950/20' : 'border-slate-700 bg-slate-900'}`}>
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm font-semibold">{title}</span>
        {visual && (
          <span className="rounded border border-[var(--accent)] bg-[color-mix(in_srgb,var(--accent)_15%,transparent)] px-2 py-0.5 text-xs font-semibold text-[var(--accent)]">
            {tr('Combat visuel', 'Battle visuals')}
          </span>
        )}
        {tag && <span className="rounded bg-slate-700/60 px-2 py-0.5 text-xs text-slate-300">{tag}</span>}
      </div>
      <p className="text-xs text-slate-300">{children}</p>
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          disabled={busy}
          onClick={onPick}
          className={`rounded-xl px-4 py-1.5 text-sm font-semibold disabled:opacity-50 ${picked ? 'bg-slate-800 hover:bg-slate-700' : 'bg-[var(--accent)] text-slate-950'}`}
        >
          {picked ? tr('Changer', 'Change') : tr('Choisir le fichier', 'Choose file')}
        </button>
        {picked && <span className="text-xs text-emerald-300">✓ {picked}</span>}
      </div>
    </div>
  )
}

// Noms des jeux sans {#Mon} : ce mot est lu dans la ROM, pas encore choisie ici.
// Page « ROM » du premier lancement : toutes les ROM au même endroit (une ROM suffit, les autres en plus).
// `only` : seulement celles-là (RomsWelcome, pour ceux qui jouaient déjà).
export default function RomStep({ only, onOk, onBusy }: { only?: RomKind[]; onOk: (ok: boolean) => void; onBusy: (busy: boolean) => void }) {
  const show = (k: RomKind): boolean => (!only || only.includes(k)) && (k !== 'hoenn' || HOENN_PLAYABLE) && (k !== 'ultra' || GEN7_PLAYABLE)
  const [gba, setGba] = useState<RomEntry | null>(null)
  const [emerald, setEmerald] = useState<RomEntry | null>(null)
  const [platinum, setPlatinum] = useState<RomEntry | null>(null)
  const [heartGold, setHeartGold] = useState<RomEntry | null>(null)
  const { ds, refresh: refreshDs } = useDsRom()
  const [ultra, setUltra] = useState<UltraRomView | null>(null)
  const [notice, setNotice] = useState<Notice>(null)
  const [busy, setBusy] = useState(false)
  const refresh = (): void => {
    refreshDs()
    void window.api.getUltraRom().then(setUltra).catch(() => setUltra(null))
    void window.api.romEntries().then((l) => {
      const usable = Object.fromEntries(l.filter((e) => e.status === 'ok').map((e) => [e.region, e.info]))
      setGba(l.find((e) => e.region === 'kanto' && e.status === 'ok') ?? null)
      setEmerald(l.find((e) => e.region === 'hoenn' && e.status === 'ok') ?? null)
      setPlatinum(l.find((e) => e.region === 'sinnoh' && e.status === 'ok') ?? null)
      setHeartGold(l.find((e) => e.region === 'johto' && e.status === 'ok') ?? null)
      onOk(REGIONS.some((r) => canPlayRegion(usable, r.id)))
    })
  }
  useEffect(refresh, []) // eslint-disable-line react-hooks/exhaustive-deps

  async function choose(kind?: 'gba' | 'ds' | '3ds'): Promise<void> {
    setBusy(true)
    onBusy(true)
    setNotice(null)
    const r = await pickRom(kind)
    setBusy(false)
    onBusy(false)
    setNotice(r.notice)
    refresh()
  }

  return (
    <div className="flex flex-col gap-3">
      <p className="text-xs text-slate-400">
        {tr(
          'Le jeu lit seulement tes fichiers : ils restent chez toi, jamais copiés.',
          'The game only reads your files: they stay on your computer, never copied.'
        )}
        {!only && (
          <>
            {' '}
            {SINNOH_PLAYABLE
              ? tr('Une seule ROM de région suffit (.gba, ou Platine en .nds) : tu joueras dans sa région.', 'A single region ROM is enough (.gba, or Platinum .nds): you will play in its region.')
              : tr('Une seule ROM de région suffit (.gba) : tu joueras dans sa région.', 'A single region ROM is enough (.gba): you will play in its region.')}
          </>
        )}
      </p>
      <RomFolder
        busy={busy}
        onBusy={(b) => {
          setBusy(b)
          onBusy(b)
        }}
        onAdd={() => void choose()}
        onChange={refresh}
      />
      {show('ultra') && <RomCard
        title={tr('Ultra-Soleil ou Ultra-Lune (.3ds)', 'Ultra Sun or Ultra Moon (.3ds)')}
        visual
        picked={ultra?.status === 'ok' ? ultra.title : undefined}
        busy={busy}
        onPick={() => void choose('3ds')}
      >
        {tr(
          'Facultatif : combats en 3D, générations 6 et 7 au Random.',
          'Optional: 3D battles, generations 6 and 7 in Random.'
        )}
      </RomCard>}
      {show('kanto') && <RomCard
        title={tr('Rouge Feu ou Vert Feuille (.gba)', 'FireRed or LeafGreen (.gba)')}
        tag={tr('Région de Kanto', 'Kanto region')}
        picked={gba ? romTitle(gba.info) : undefined}
        busy={busy}
        onPick={() => void choose('gba')}
      >
        {tr('Pour jouer à Kanto, seul ou avec tes amis. Versions française et USA acceptées.', 'To play in Kanto, alone or with friends. French and USA versions accepted.')}
      </RomCard>}
      {show('hoenn') && <RomCard
        title={tr('Émeraude (.gba)', 'Emerald (.gba)')}
        tag={tr('Région de Hoenn', 'Hoenn region')}
        picked={emerald ? romTitle(emerald.info) : undefined}
        busy={busy}
        onPick={() => void choose('gba')}
      >
        {tr(
          'Pour jouer à Hoenn (bêta), seul ou avec tes amis. Versions française et USA acceptées.',
          'To play in Hoenn (beta), alone or with friends. French and USA versions accepted.'
        )}
      </RomCard>}
      {!only && SINNOH_PLAYABLE && <RomCard
        title={tr('Platine (.nds)', 'Platinum (.nds)')}
        tag={tr('Région de Sinnoh', 'Sinnoh region')}
        picked={platinum ? romTitle(platinum.info) : undefined}
        busy={busy}
        onPick={() => void choose('ds')}
      >
        {tr(
          'Pour jouer à Sinnoh (bêta), seul ou avec tes amis, et la génération 4 au Random. Version française.',
          'To play in Sinnoh (beta), alone or with friends, and generation 4 in Random. French version.'
        )}
      </RomCard>}
      {!only && JOHTO_PLAYABLE && <RomCard
        title={tr('HeartGold (.nds)', 'HeartGold (.nds)')}
        tag={tr('Région de Johto', 'Johto region')}
        picked={heartGold ? romTitle(heartGold.info) : undefined}
        busy={busy}
        onPick={() => void choose('ds')}
      >
        {tr('Pour visiter Johto (en construction). Version française.', 'To visit Johto (work in progress). French version.')}
      </RomCard>}
      {show('ds') && <RomCard
        title={tr('Blanc 2 ou Noir 2 (.nds)', 'White 2 or Black 2 (.nds)')}
        visual
        tag={UNYS_PLAYABLE ? tr('Région d’Unys (Blanc 2)', 'Unova region (White 2)') : undefined}
        picked={ds?.status === 'ok' ? ds.title : undefined}
        busy={busy}
        onPick={() => void choose('ds')}
      >
        {tr(
          'Facultatif : combats animés, générations 4 et 5 au Random, Arène.',
          'Optional: animated battles, generations 4 and 5 in Random, Arena.'
        )}
      </RomCard>}
      {!only && SOON_REGIONS.map((r) => (
        <div key={r.id} className="flex flex-wrap items-center gap-2 rounded-xl border-2 border-slate-700 bg-slate-900 p-3 opacity-60">
          <span className="text-sm font-semibold">{r.game}</span>
          <span className="rounded bg-slate-700/60 px-2 py-0.5 text-xs text-slate-300">{tr(`Région de ${r.name}`, `${r.name} region`)}</span>
          <SoonTag />
        </div>
      ))}
      <ExtractLog busy={busy} />
      <NoticeLine notice={notice} />
    </div>
  )
}
