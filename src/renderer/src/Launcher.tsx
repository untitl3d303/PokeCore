import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { APP_NAME } from '@shared/constants'
import logoUrl from './assets/logo.jpg'
import type { RomList } from '@shared/api'
import { MODES, REGIONS, type Region } from '@shared/game'
import SoonRegions from './ui/SoonRegion'
import { canPlayRegion, defaultRegion, romNeeded } from '@shared/romKinds'
import { genBlock, genCap } from '@shared/randomizer/gens'
import { shinyLabel, type GameRules } from '@shared/rules'
import { newSeed } from '@shared/randomizer/options'
import RulesPanel from './settings/RulesPanel'
import { DIFFICULTIES, type Difficulty } from '@shared/difficulty'
import type { SlotSummary } from '@shared/mon'
import SlotPicker, { NEW_SLOT } from './SlotPicker'
import SettingsMenu from './settings/SettingsMenu'
import { FriendsButton, GearIcon, NetCell } from './NetBadge'
import UpdateBanner from './UpdateBanner'
import LauncherPc from './LauncherPc'
import LauncherRoms, { pickRom } from './LauncherRoms'
import DsWarning from './settings/DsWarning'
import CharacterPanel from './CharacterPanel'
import LauncherMulti from './LauncherMulti'
import LauncherTwin from './twin/LauncherTwin'
import { TWIN_PLAYABLE } from '@shared/twinGate'
import LauncherOnline from './LauncherOnline'
import LauncherArena from './arena/LauncherArena'
import { useNet } from './net/session'
import Modal from './ui/Modal'
import { onlyStarted, type MultiSave } from '@shared/coop/multiSave'
import { useMenuNav } from './ui/useMenuNav'
import { tr } from '@shared/lang/tr'
import { romTitle } from '@shared/rom'
import HudFrame from './ui/HudFrame'
import HudOrb from './ui/HudOrb'
import HudScroll from './ui/HudScroll'
import ArenaInviteBanner from './arena/ArenaInviteBanner'
import ArenaBattle from './arena/ArenaBattle'
import { useArenaBattle } from './net/arenaBattle'

// Haut de l'écran (boutons PC / perso / réglages, onglets) : parcouru au focus clavier.
const inZone = (el: Element | null): boolean => !!el?.closest('[data-navzone]')

interface Props {
  username: string
  onLaunch: (slot: string, region: Region) => Promise<void>
  multi: MultiSave[]
  onOpenMulti: (m: MultiSave) => void
  onCreateRoom: (region: Region, invite?: string) => void
  onJoinInvite: (host: string) => void
  onDeleteMulti: (id: string) => void
}

type Tab = 'solo' | 'multi' | 'twin' | 'arena'
type Panel = 'rom' | 'pc' | 'char' | 'online'
const panelTitle = (p: Panel): string =>
  ({ rom: tr('Mes ROM', 'My ROMs'), pc: tr('PC général', 'General PC'), char: tr('Mon personnage', 'My character'), online: tr('Amis', 'Friends') })[p]

type StepId = 'save' | 'diff' | 'go'
const stepLabel = (s: StepId): string =>
  ({ save: tr('Sauvegarde', 'Save'), diff: tr('Réglages', 'Settings'), go: tr('Lancer', 'Launch') })[s]

// Sauvegardes dont la difficulté est mémorisée : on ne la redemande plus (par sauvegarde, dans ce poste).
const SKIP_KEY = 'pokecoop.diffSkip'
function loadSkip(): Record<string, Difficulty> {
  try {
    return JSON.parse(localStorage.getItem(SKIP_KEY) ?? '{}') as Record<string, Difficulty>
  } catch {
    return {}
  }
}
function saveSkip(m: Record<string, Difficulty>): void {
  try {
    localStorage.setItem(SKIP_KEY, JSON.stringify(m))
  } catch {
    // pas grave : la difficulté sera simplement redemandée
  }
}

// Une ligne de choix, même style que les listes du Sac.
function Choice({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      tabIndex={-1}
      aria-pressed={on}
      onClick={(e) => {
        e.currentTarget.blur()
        onClick()
      }}
      className={`hud-choice flex w-full flex-col gap-0.5 rounded-xl border-2 px-4 py-3 text-left ${
        on ? 'border-[var(--accent)] bg-slate-800 shadow-lg' : 'border-transparent bg-slate-800/50 text-slate-300 hover:bg-slate-800'
      }`}
    >
      {children}
    </button>
  )
}

// Lanceur en assistant : un choix à la fois (sauvegarde, puis réglages dont la région pour une nouvelle partie), puis Lancer.
export default function Launcher(p: Props) {
  const [step, setStep] = useState(0)
  const [reached, setReached] = useState(0) // dernière étape débloquée : on ne saute pas un choix obligatoire
  const [skipMap, setSkipMap] = useState<Record<string, Difficulty>>(loadSkip)
  const [picked, setRegion] = useState<Region | null>(null) // région choisie à la main (nouvelle partie)
  const [noAsk, setNoAsk] = useState(false)
  const [rules, setRules] = useState<GameRules | null>(null)
  const [difficulty, setDifficulty] = useState<Difficulty>('normal')
  const [roms, setRoms] = useState<RomList>({})
  const [romsBusy, setRomsBusy] = useState(true) // ROM en préparation (premier lancement ou mise à jour du jeu)
  const [usum, setUsum] = useState(false) // ROM d'Ultra-Soleil (générations 6 et 7)
  const [bw2, setBw2] = useState<boolean | null>(null) // ROM DS Blanc 2 / Noir 2 présente (null = pas encore lu)
  const region = picked ?? defaultRegion(roms) // sans choix : la première ROM GBA présente
  const [slots, setSlots] = useState<SlotSummary[]>([])
  const [slot, setSlot] = useState<string>(NEW_SLOT)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [panel, setPanel] = useState<Panel | null>(null) // fenêtre pop-up ouverte
  const [tab, setTab] = useState<Tab>('solo')
  const [twinStep, setTwinStep] = useState(0)
  const arenaInvites = useNet().arenaInvites.length
  const [version, setVersion] = useState<string | null>(null)
  useEffect(() => {
    void window.api.appVersion().then(setVersion)
  }, [])

  // Une sauvegarde liée à une partie multi est réservée au multi : elle n'apparaît pas dans Solo
  // (bouton « Passer en solo » dans l'onglet Multi pour la récupérer).
  const multiSlots = new Set(p.multi.map((m) => m.slotId).filter(Boolean))
  const soloSlots = slots.filter((s) => !multiSlots.has(s.id))
  const multiKey = [...multiSlots].sort().join(',')
  const refreshSlots = useCallback((): void => {
    void window.api.listSlots().then((all) => {
      setSlots(all)
      const ids = new Set(multiKey.split(','))
      const l = all.filter((s) => !ids.has(s.id))
      setSlot((cur) => (cur !== NEW_SLOT && l.some((s) => s.id === cur) ? cur : (l[0]?.id ?? NEW_SLOT)))
    })
  }, [multiKey])
  const refreshRoms = useCallback((): void => {
    window.api
      .listRoms()
      .then(setRoms)
      .catch(() => setRoms({}))
      .finally(() => setRomsBusy(false))
    void window.api
      .getDsRom()
      .then((d) => {
        setBw2(d.status === 'ok')
        setUsum(d.usum === true)
      })
      .catch(() => setBw2(false))
  }, [])
  useEffect(() => {
    refreshSlots()
    refreshRoms()
    // Nouvelle graine à chaque ouverture : deux nouvelles parties Random ne donnent pas le même monde.
    void window.api.getRun().then((r) => (r.random ? window.api.setRun({ random: { ...r.random, seed: newSeed() } }) : r)).then((r) => {
      setRules(r)
      setDifficulty(r.difficulty)
    })
  }, [refreshSlots, refreshRoms])

  const remembered = slot !== NEW_SLOT ? skipMap[slot] : undefined
  useEffect(() => {
    setNoAsk(remembered !== undefined)
    if (remembered) {
      setDifficulty(remembered)
      void window.api.setRun({ difficulty: remembered })
    }
  }, [slot, remembered])

  const changeRules = (patch: Partial<GameRules>): void => {
    setRules((cur) => (cur ? { ...cur, ...patch } : cur))
    if (patch.difficulty) setDifficulty(patch.difficulty)
    void window.api.setRun(patch).then((r) => {
      setRules(r)
      setDifficulty(r.difficulty)
    })
  }
  const pickDifficulty = (d: Difficulty): void => changeRules({ difficulty: d })

  async function handleImport(): Promise<void> {
    setBusy(true)
    setNotice(null)
    const { rom, notice: n } = await pickRom()
    if (rom) {
      setRoms((prev) => ({ ...prev, [rom.region]: rom }))
      setRegion(rom.region)
    }
    setNotice(n)
    setBusy(false)
  }

  // Une sauvegarde existante a déjà sa carte : seule une nouvelle partie demande la carte.
  const isNew = slot === NEW_SLOT
  const steps: StepId[] = ['save', ...(isNew ? (['diff'] as StepId[]) : []), 'go']
  const cur: StepId | 'none' = tab === 'solo' ? steps[Math.min(step, steps.length - 1)] : 'none'
  const slotRegion = (id: string): Region => slots.find((s) => s.id === id)?.region ?? 'kanto'
  const effRegion: Region = isNew ? region : slotRegion(slot)
  // Partie commencée en Random : toutes les images de ses générations doivent être là (la sauvegarde n'est pas touchée).
  const cap = bw2 === null ? null : genCap(roms, bw2, usum)
  const gensBlock = (id: string): string | null => {
    const r = slots.find((s) => s.id === id)?.random
    return r && cap !== null ? genBlock(r, cap) : null
  }
  // Pourquoi une sauvegarde ne s'ouvre pas (2J scindé) : ROM ou images manquantes.
  const blockOf = (s: SlotSummary): string | null =>
    !canPlayRegion(roms, s.region) ? romNeeded(s.region) : !s.random ? null : cap === null ? tr('Lecture...', 'Reading...') : genBlock(s.random, cap)
  const canPlay = canPlayRegion(roms, effRegion) && !gensBlock(slot) && (cap !== null || isNew)
  const last = cur === 'go'
  const canNext = cur === 'diff' || last ? canPlay : true
  const pickSlot = (id: string): void => {
    setSlot(id)
    setReached(0)
  }
  // Clic sur une sauvegarde existante : lancement direct (sans carte ni difficulté).
  const clickSlot = (id: string): void => {
    pickSlot(id)
    if (id === NEW_SLOT) return
    if (canPlayRegion(roms, slotRegion(id)) && cap !== null && !gensBlock(id)) void p.onLaunch(id, slotRegion(id))
    else {
      setStep(1)
      setReached(1)
    }
  }
  const remember = (): void => {
    if (slot === NEW_SLOT) return
    const m = { ...skipMap }
    if (noAsk) m[slot] = difficulty
    else delete m[slot]
    setSkipMap(m)
    saveSkip(m)
  }
  const next = (): void => {
    if (!canNext) return
    if (cur === 'save' && !isNew) clickSlot(slot)
    else if (!last) {
      setStep(step + 1)
      setReached((r) => Math.max(r, step + 1))
    } else {
      remember()
      void p.onLaunch(slot, effRegion)
    }
  }
  const back = (): void => setStep((s) => Math.max(0, s - 1))

  // Clavier. Solo : flèches = choisir dans la liste, Entrée / Z = suivant, retour = étape précédente ;
  // flèche haut en tête de liste = monter vers les onglets et boutons du haut (focus visible), flèche bas pour revenir.
  // Multi : flèches = bouton voisin, Entrée = cliquer, retour = onglet Solo.
  const rootRef = useRef<HTMLDivElement>(null)
  const toZone = (): void => rootRef.current?.querySelector<HTMLElement>(`[data-tab="${tab}"]`)?.focus()
  const soloKey = (e: KeyboardEvent, a: string | null): boolean => {
    if (tab !== 'solo' || inZone(document.activeElement) || !a || a === 'back') return false
    if (a === 'confirm') {
      if (!e.repeat) next()
      return true
    }
    const delta = a === 'up' || a === 'left' ? -1 : 1
    const move = <T,>(list: T[], idx: number, set: (v: T) => void): void => {
      if (a === 'up' && idx <= 0) toZone()
      else set(list[Math.min(list.length - 1, Math.max(0, idx + delta))])
    }
    if (cur === 'diff' && (a === 'left' || a === 'right')) setRegion(REGIONS[Math.min(REGIONS.length - 1, Math.max(0, REGIONS.findIndex((r) => r.id === region) + delta))].id)
    else if (cur === 'save') move([...soloSlots.map((s) => s.id), NEW_SLOT], slot === NEW_SLOT ? soloSlots.length : soloSlots.findIndex((s) => s.id === slot), pickSlot)
    else if (cur === 'diff') move(DIFFICULTIES.map((x) => x.id), DIFFICULTIES.findIndex((x) => x.id === difficulty), pickDifficulty)
    else if (a === 'up') toZone()
    return true
  }
  // Combat d'Arène affiché : le clavier est au combat seul (sinon Échap changeait d'onglet et cachait le combat,
  // et Entrée pouvait cliquer une partie du lanceur derrière l'écran de combat)
  const fight = useArenaBattle()
  const inArenaBattle = !!fight.id && (fight.side !== null || fight.watching)
  useMenuNav(rootRef, {
    enabled: !settingsOpen && !inArenaBattle,
    onKey: soloKey,
    filter: tab === 'solo' ? inZone : undefined,
    onEdge: (d) => {
      if (tab === 'solo' && d === 'down') (document.activeElement as HTMLElement | null)?.blur()
    },
    onBack: () => {
      const a = document.activeElement as HTMLElement | null
      if (tab === 'solo' && inZone(a)) a?.blur()
      else if (tab === 'twin' && twinStep > 0) setTwinStep(twinStep - 1)
      else if (tab !== 'solo') setTab('solo')
      else back()
    }
  })

  const regionInfo = REGIONS.find((r) => r.id === effRegion) ?? REGIONS[0]
  const slotInfo = soloSlots.find((s) => s.id === slot)
  const diffInfo = DIFFICULTIES.find((d) => d.id === difficulty)!

  return (
    <div ref={rootRef} className="hud-bg relative h-full w-full overflow-hidden bg-slate-950">
      <HudFrame />
      <div className="hud-inner relative flex h-full w-full flex-col gap-3 overflow-y-auto overflow-x-hidden bg-slate-900 p-5 text-slate-100">
        <div data-navzone className="hud-band">
          <h1 className="hud-title flex items-center gap-2 text-xl font-semibold tracking-wide text-[var(--accent)]">
            <HudOrb />
            <span className="hud-logo-wrap">
              <span className="hud-logo block h-9 w-9 shrink-0 overflow-hidden rounded-full">
                <img src={logoUrl} alt="" className="h-full w-full scale-[1.37] object-cover" />
              </span>
            </span>
            <span className="hud-title-text">{APP_NAME}</span>
            <span className="text-xs font-normal tracking-normal text-slate-400">{version === null ? '' : version ? `v${version}` : 'dev'}</span>
          </h1>
          {/* cases de même largeur, PC et Skin à gauche (choix du joueur) */}
          <div className="hud-cells">
            {(['pc', 'char', 'rom'] as const).map((id) => (
              <button key={id} type="button" tabIndex={-1} title={id === 'char' ? tr('Mon personnage', 'My character') : undefined} onClick={() => setPanel(id)} className="hud-cell">
                {id === 'rom' ? 'ROM' : id === 'pc' ? 'PC' : 'Skin'}
              </button>
            ))}
            <FriendsButton className="hud-cell" onClick={() => setPanel('online')} />
            <NetCell />
            <button type="button" tabIndex={-1} title={tr('Paramètres', 'Settings')} onClick={() => setSettingsOpen(true)} className="hud-cell">
              <GearIcon />
            </button>
          </div>
        </div>
        <div data-navzone className="hud-tabs hud-tabrow flex gap-2 pb-1">
          {([['solo', 'Solo'], ['multi', 'Multi'], ...(TWIN_PLAYABLE ? [['twin', tr('2J scindé', 'Split 2P')]] : []), ['arena', tr('Arène', 'Arena')]] as [Tab, string][]).map(([id, name]) => (
            <button
              key={id}
              data-tab={id}
              aria-pressed={tab === id}
              type="button"
              tabIndex={-1}
              onClick={() => setTab(id)}
              className={`hud-seg hud-tab rounded-xl px-5 py-1.5 text-sm font-bold ${tab === id ? 'bg-[var(--accent)] text-slate-950' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'}`}
            >
              {name}
              {id === 'multi' && onlyStarted(p.multi).length > 0 ? ` (${onlyStarted(p.multi).length})` : ''}
              {id === 'arena' && arenaInvites > 0 ? ` (${arenaInvites})` : ''}
            </button>
          ))}
        </div>
        <UpdateBanner />
        <ArenaInviteBanner onOpenTab={() => setTab('arena')} />
        <ArenaBattle me={p.username} />

        {tab === 'solo' && (
        <div className="hud-steps flex flex-wrap gap-2">
          {steps.map((s, i) => (
            <button
              key={s}
              aria-pressed={i === step}
              type="button"
              tabIndex={-1}
              disabled={i > reached}
              onClick={() => setStep(i)}
              className={`hud-seg rounded-full px-4 py-1 text-sm font-medium transition-colors ${
                i === step ? 'bg-[var(--accent)] text-slate-950' : i < step ? 'bg-slate-700 text-slate-200' : 'bg-slate-800 text-slate-400 hover:bg-slate-700'
              } disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-slate-800`}
            >
              {i + 1}. {stepLabel(s)}
            </button>
          ))}
        </div>
        )}

        {tab === 'twin' && (
          <LauncherTwin slots={soloSlots} groups={slots.filter((s) => multiSlots.has(s.id))} rules={rules} diffOf={(id) => skipMap[id]} blockOf={blockOf} regions={REGIONS.filter((r) => canPlayRegion(roms, r.id)).map((r) => r.id)} step={twinStep} onStep={setTwinStep} />
        )}
        {tab !== 'twin' && <HudScroll className="min-h-0 flex-1" inner="flex flex-col gap-2 px-1 py-1">
          {tab === 'arena' && <LauncherArena onOpenRom={() => setPanel('rom')} />}
          {tab === 'multi' && (
            <LauncherMulti saves={p.multi} slots={slots} regions={REGIONS.filter((r) => canPlayRegion(roms, r.id)).map((r) => r.id)} onOpen={p.onOpenMulti} onCreate={(r) => p.onCreateRoom(r)} onJoin={p.onJoinInvite} onDelete={(id) => { const m = p.multi.find((x) => x.id === id); p.onDeleteMulti(id); if (m?.slotId) void window.api.deleteSlot(m.slotId).then(refreshSlots) }} onToSolo={(id) => { p.onDeleteMulti(id); setTab('solo') }} />
          )}

          {cur === 'save' && (
            <>
              <div className="text-sm text-slate-400">{tr('Choisis ta sauvegarde.', 'Choose your save.')}</div>
              <SlotPicker slots={soloSlots} selected={slot} onSelect={clickSlot} onDelete={(id) => void window.api.deleteSlot(id).then(refreshSlots)} />
            </>
          )}

          {cur === 'diff' && (
            <>
              <div className="text-sm text-slate-400">{tr('Région de la partie (← → pour changer) :', 'Region of the game (← → to change):')}</div>
              <div className="grid grid-cols-2 gap-2">
                {REGIONS.map((r) => (
                  <Choice key={r.id} on={region === r.id} onClick={() => setRegion(r.id)}>
                    <div className="flex items-center gap-2 text-lg font-bold">
                      {r.name}
                      {canPlayRegion(roms, r.id) && <span className="rounded bg-emerald-500/20 px-2 py-0.5 text-xs text-emerald-300">{tr('ROM prête', 'ROM ready')}</span>}
                      {r.id !== 'kanto' && <span className="rounded bg-amber-500/20 px-2 py-0.5 text-xs text-amber-300">{tr('bêta', 'beta')}</span>}
                    </div>
                    <div className="text-sm text-slate-400">{r.game}</div>
                    {!romsBusy && !canPlayRegion(roms, r.id) && <div className="text-xs text-amber-300">{romNeeded(r.id)}</div>}
                  </Choice>
                ))}
                <SoonRegions />
              </div>
              <div className="mt-2 flex items-center gap-3">
                <button type="button" tabIndex={-1} disabled={busy} onClick={() => void handleImport()} className="rounded-xl bg-slate-800 px-4 py-2 text-sm font-semibold hover:bg-slate-700 disabled:opacity-50">
                  {busy ? tr('Lecture...', 'Reading...') : tr('Importer une ROM', 'Import a ROM')}
                </button>
                <span className="text-xs text-slate-400">
                  {roms[region]
                    ? tr(`${romTitle(roms[region]!)} · empreinte ${roms[region]!.sha1.slice(0, 8)}`, `${romTitle(roms[region]!)} · fingerprint ${roms[region]!.sha1.slice(0, 8)}`)
                    : tr('Aucune ROM importée pour cette carte.', 'No ROM imported for this map.')}
                </span>
              </div>
              {notice && <p className={notice.kind === 'ok' ? 'text-sm text-emerald-300' : 'text-sm text-red-400'}>{notice.text}</p>}
              <div className="text-sm text-slate-400">{tr('Règles de la partie : le même menu qu’en coop. Difficulté, Shiny et niveau maximum restent modifiables dans Paramètres > Partie ; le Random est figé au début de l’aventure.', 'Game rules: the same menu as in co-op. Difficulty, Shiny and level cap can still be changed in Settings > Game; Random is fixed at the start of the adventure.')}</div>
              {rules && <RulesPanel region={region} value={rules} onChange={changeRules} />}
            </>
          )}

          {last && (
            <>
              <div className="hud-panel flex flex-col gap-1 rounded-2xl border border-slate-800 bg-gradient-to-b from-slate-800 to-slate-900 p-4">
                <div className="text-lg font-semibold">{tr('Récapitulatif', 'Summary')}</div>
                <div className="text-sm text-slate-300">{tr('Carte : ', 'Map: ')}<strong>{regionInfo.name}</strong> ({regionInfo.game})</div>
                <div className="text-sm text-slate-300">{tr('Partie : ', 'Game: ')}<strong>{slotInfo ? slotInfo.trainerName : tr('Nouvelle partie', 'New game')}</strong></div>
                <div className="text-sm text-slate-300">{tr('Difficulté : ', 'Difficulty: ')}<strong>{diffInfo.name}</strong>{remembered ? tr(' (mémorisée)', ' (remembered)') : ''}</div>
                {rules && isNew && (
                  <div className="text-sm text-slate-300">
                    {tr('Règles : ', 'Rules: ')}<strong>{MODES.find((m) => m.id === rules.mode)?.name}</strong> · Shiny <strong>{shinyLabel(rules.shinyOdds)}</strong>{rules.shinyPerfectIvs ? tr(' (IV parfaits)', ' (perfect IVs)') : ''} · {tr('Niveau maximum ', 'Level cap ')}<strong>{rules.levelCap ? tr('oui', 'yes') : tr('non', 'no')}</strong> · Random <strong>{rules.random ? tr(`oui (graine ${rules.random.seed})`, `yes (seed ${rules.random.seed})`) : tr('non', 'no')}</strong>
                  </div>
                )}
                {slotInfo?.random && <div className="text-sm text-slate-300">Random : <strong>{tr(`oui (graine ${slotInfo.random.seed})`, `yes (seed ${slotInfo.random.seed})`)}</strong></div>}
              </div>
              <DsWarning random={isNew ? null : slotInfo?.random} onDone={refreshRoms} />
              {!canPlay && romsBusy && <p className="animate-pulse text-sm text-slate-300">{tr('Préparation de la ROM... (une seule fois après une mise à jour)', 'Preparing the ROM... (only once after an update)')}</p>}
              {!canPlayRegion(roms, effRegion) && !romsBusy && (
                <div className="flex flex-wrap items-center gap-3">
                  <p className="text-sm text-red-400">{romNeeded(effRegion)}</p>
                  <button type="button" tabIndex={-1} disabled={busy} onClick={() => void handleImport()} className="rounded-xl bg-slate-800 px-4 py-2 text-sm font-semibold hover:bg-slate-700 disabled:opacity-50">
                    {busy ? tr('Lecture...', 'Reading...') : tr('Importer une ROM', 'Import a ROM')}
                  </button>
                </div>
              )}
            </>
          )}
        </HudScroll>}

        {tab === 'solo' && (
        <div className="hud-foot">
          <button type="button" tabIndex={-1} disabled={step === 0} onClick={back} className="hud-btn hud-ear-l rounded-xl bg-slate-800 px-5 py-2 text-sm font-semibold hover:bg-slate-700 disabled:opacity-30">
            {tr('← Précédent', '← Previous')}
          </button>
          <div className="flex gap-2">
            <button
              type="button"
              tabIndex={-1}
              disabled={!canNext}
              onClick={next}
              className="hud-go hud-ear-r rounded-xl bg-[var(--accent)] px-6 py-2 text-sm font-semibold text-slate-950 disabled:opacity-40"
            >
              {last ? tr('Lancer', 'Launch') : tr('Suivant →', 'Next →')}
            </button>
          </div>
        </div>
        )}
      </div>
      {panel && (
        <Modal title={panelTitle(panel)} wide={panel === 'char'} bare={panel === 'pc'} onClose={() => setPanel(null)}>
          {panel === 'rom' && <LauncherRoms onChange={refreshRoms} />}
          {panel === 'pc' && <LauncherPc onClose={() => setPanel(null)} />}
          {panel === 'char' && <CharacterPanel bare />}
          {panel === 'online' && <LauncherOnline onRoomWith={(f) => p.onCreateRoom(canPlayRegion(roms, region) ? region : defaultRegion(roms), f)} onJoin={p.onJoinInvite} />}
        </Modal>
      )}
      {settingsOpen && (
        <div className="fixed inset-0 z-30">
          <SettingsMenu onClose={() => { setSettingsOpen(false); refreshRoms() }} />
        </div>
      )}
    </div>
  )
}
