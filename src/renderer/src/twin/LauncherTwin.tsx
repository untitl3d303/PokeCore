// Onglet « 2J scindé » du lanceur : mode, joueurs ou commandes, parties, puis lancer les deux d'un coup.
import { useCallback, useEffect, useState } from 'react'
import type { ProfileData } from '@shared/api'
import type { Difficulty } from '@shared/difficulty'
import type { Region } from '@shared/game'
import { tr } from '@shared/lang/tr'
import type { SlotSummary } from '@shared/mon'
import { newSeed } from '@shared/randomizer/options'
import type { GameRules } from '@shared/rules'
import type { Guest, Part, TwinInput, TwinMode, TwinSettings, TwinStart } from '@shared/twin'
import Popup from '../Popup'
import { NEW_SLOT, playTime } from '../SlotPicker'
import HudScroll from '../ui/HudScroll'
import { packInvites } from '../net/session'
import { skinImage, useWardrobes } from './skinPic'
import { readPrefs } from './twinBoot'
import TwinPlayers, { connectedPads } from './TwinPlayers'
import TwinSaves, { regionName, type Choice } from './TwinSaves'
import { inputName, Opt, StepGo, StepKeys, StepMode, swapButton, type Summary } from './TwinSteps'
import '../assets/twin.css'

const LAST_KEY = 'pokecoop.twin-last' // choix de la dernière fois
interface Last { mode?: TwinMode; link?: boolean; guest?: string | null; inputs?: [TwinInput, TwinInput] }
function readLast(): Last {
  try {
    return (JSON.parse(localStorage.getItem(LAST_KEY) ?? '{}') ?? {}) as Last
  } catch {
    return {}
  }
}

interface Props {
  slots: SlotSummary[] // mes sauvegardes, sans celles du multi
  groups: SlotSummary[] // celles du multi : seulement pour « Ensemble »
  rules: GameRules | null // mes derniers réglages de partie
  diffOf: (slot: string) => Difficulty | undefined // difficulté mémorisée d'une sauvegarde
  blockOf: (s: SlotSummary) => string | null
  regions: Region[]
  step: number
  onStep: (n: number) => void
}

export default function LauncherTwin({ slots: solo, groups, rules, diffOf, blockOf, regions, step, onStep }: Props) {
  const [last] = useState(readLast)
  const [mode, setMode] = useState<TwinMode>(last.mode === 'duo' ? 'duo' : 'solo')
  const [link, setLink] = useState(last.link !== false)
  const [settings, setSettings] = useState<TwinSettings | null>(null)
  const [me, setMe] = useState<ProfileData | null>(null)
  const [guests, setGuests] = useState<Guest[] | null>(null)
  const [guestId, setGuestId] = useState<string | null>(last.guest ?? null)
  const [theirs, setTheirs] = useState<SlotSummary[]>([])
  const [lend, setLend] = useState(false)
  const [inputs, setInputs] = useState<[TwinInput, TwinInput]>(last.inputs?.length === 2 ? last.inputs : [{ kind: 'keyboard' }, { kind: 'pad', index: connectedPads()[0]?.index ?? 0 }])
  const [picked, setPicked] = useState<[Choice | null, Choice | null]>([null, null])
  const [reached, setReached] = useState(step)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const all = useWardrobes()

  const refreshGuests = useCallback(async (): Promise<void> => setGuests(await window.api.listGuests().catch(() => [])), [])
  useEffect(() => {
    void window.api.twinSettings().then(setSettings)
    void window.api.getProfile().then(setMe)
    void refreshGuests()
  }, [refreshGuests])
  const changeSettings = useCallback((c: Partial<TwinSettings>): void => void window.api.twinSettings(c).then(setSettings), [])

  const duo = mode === 'duo'
  const guest = guests?.find((g) => g.id === guestId) ?? null
  useEffect(() => {
    let alive = true
    setTheirs([])
    if (guest?.id) void window.api.guestSlots(guest.id).then((l) => alive && setTheirs(l), () => undefined)
    return () => {
      alive = false
    }
  }, [guest?.id])

  // Mes sauvegardes des deux côtés (Solo x2, ou prêt) : la même ne s'ouvre pas deux fois.
  const shared = !duo || lend
  const slots = link ? [...solo, ...groups] : solo
  const lists: [SlotSummary[], SlotSummary[]] = [slots, shared ? slots : theirs]
  const fresh = (part: Part): Choice => ({
    slot: NEW_SLOT,
    region: regions[0] ?? 'kanto',
    rules: rules && part === 1 && rules.random ? { ...rules, random: { ...rules.random, seed: newSeed() } } : rules // deux mondes Random différents
  })
  const stop = (part: Part, s: SlotSummary, first: Choice | null): string | null =>
    s.busy || (shared && s.id === first?.slot) ? tr('déjà ouverte dans l’autre partie', 'already open in the other game')
    : link && first && s.region !== regionOf(0, first) ? tr('autre région : pas possible en « Ensemble »', 'other region: not possible in “Together”')
    : blockOf(s)
  const regionOf = (part: Part, c: Choice): Region => lists[part].find((s) => s.id === c.slot)?.region ?? c.region
  // le choix fait à la main s'il tient encore, sinon la première sauvegarde possible
  const settle = (part: Part, first: Choice | null): Choice => {
    const base = fresh(part), mine = picked[part]
    const kept = mine ? { ...mine, rules: mine.rules ?? base.rules, region: regions.includes(mine.region) ? mine.region : base.region } : base
    if (link && first) kept.region = regionOf(0, first) // une partie commune se joue dans une seule région
    const ok = (s: SlotSummary): boolean => !stop(part, s, first)
    if (mine && (mine.slot === NEW_SLOT || lists[part].some((s) => s.id === mine.slot && ok(s)))) return kept
    return { ...kept, slot: lists[part].find(ok)?.id ?? NEW_SLOT }
  }
  const c0 = settle(0, null)
  const choices: [Choice, Choice] = [c0, settle(1, c0)]
  const pick = (part: Part, c: Choice): void => setPicked(part === 0 ? [c, picked[1]] : [picked[0], c])

  const names = [tr('Mode', 'Mode'), duo ? tr('Joueurs', 'Players') : tr('Commandes', 'Controls'), tr('Parties', 'Games'), tr('Lancer', 'Launch')]
  const lastStep = step === 3
  const ready = (!duo || !!guest) && choices.every((c) => c.slot !== NEW_SLOT || regions.length > 0)
  const canNext = !busy && (step === 0 || (step === 1 ? !duo || !!guest : ready))
  const go = (n: number): void => {
    setReached(Math.max(reached, n))
    onStep(n)
  }

  const start = (part: Part): TwinStart => {
    const c = choices[part], save = lists[part].find((s) => s.id === c.slot)
    if (link) return { slot: save?.id ?? null, region: regionOf(part, c) } // règles : celles du salon
    if (!save) return { slot: null, region: c.region, rules: c.rules ?? undefined }
    // ma sauvegarde garde mes règles, même jouée par l'autre page ; celle d'un invité garde les siennes
    const mine = (part === 0 || shared) && rules ? { rules: { ...rules, difficulty: diffOf(save.id) ?? rules.difficulty } } : {}
    return { slot: save.id, region: save.region, ...mine }
  }
  const launch = async (): Promise<void> => {
    setBusy(true)
    localStorage.setItem(LAST_KEY, JSON.stringify({ mode, link, guest: guestId, inputs } satisfies Last))
    if (link) packInvites()
    const no = await window.api
      .twinOpen({ mode, link, guest: duo ? (guest?.id ?? null) : null, lend: duo && lend, inputs, starts: [start(0), start(1)], prefs: readPrefs() })
      .catch(() => tr('Les deux parties n’ont pas pu s’ouvrir.', 'The two games could not be opened.'))
    // réussi : cette page est remplacée par les deux parties
    if (no) {
      setError(no)
      setBusy(false)
    }
  }

  const myName = me?.username || me?.trainerName || '...'
  const whoIs = (part: Part): string => (part === 1 && duo ? (guest?.trainerName ?? '') : myName)
  const sideName = (part: Part): string => `${duo ? tr('Joueur', 'Player') : tr('Partie', 'Game')} ${part + 1}`
  const summary = (part: Part): Summary => {
    const c = choices[part], save = lists[part].find((s) => s.id === c.slot), his = part === 1 && duo
    const pads = connectedPads().map((p) => p.index), key = [settings?.switchKey, swapButton()].filter(Boolean).join(tr(' ou ', ' or '))
    return {
      name: whoIs(part),
      color: (his ? guest?.nameColor : me?.nameColor) ?? -1,
      image: skinImage((his ? guest?.skins : me?.skins) ?? null, all),
      save: save ? `${save.trainerName}, ${regionName(save.region)}, ${playTime(save.playSeconds)}` : `${tr('Nouvelle partie', 'New game')}, ${regionName(c.region)}`,
      control: duo ? inputName(inputs[part], pads) : part ? tr(`${key} pour y passer`, `${key} to switch to it`) : tr('Active au départ', 'Active at start')
    }
  }

  return (
    <>
      <div className="hud-steps flex flex-wrap gap-2">
        {names.map((n, i) => (
          <button key={i} type="button" tabIndex={-1} aria-pressed={i === step} disabled={busy || i > reached || (i > 1 && !ready)} onClick={() => go(i)} className="hud-seg rounded-full px-4 py-1 text-sm font-medium text-slate-300 disabled:cursor-not-allowed disabled:opacity-40">
            {i + 1}. {n}
          </button>
        ))}
      </div>
      <HudScroll className="min-h-0 flex-1" inner="tw flex flex-col gap-2 px-1 py-1">
        {step === 0 && settings && <StepMode mode={mode} onMode={setMode} link={link} onLink={setLink} settings={settings} onSettings={changeSettings} />}
        {step === 1 && !duo && settings && <StepKeys settings={settings} onSettings={changeSettings} />}
        {step === 1 && duo && guests && <TwinPlayers me={me} guests={guests} guest={guest} all={all} inputs={inputs} onInputs={setInputs} onGuest={setGuestId} onGuests={refreshGuests} />}
        {step === 2 && (
          <>
          {link && <div className="tw-sub">{tr('Ensemble : les deux parties doivent être dans la même région. Les règles se choisissent dans le salon, juste après.', 'Together: both games must be in the same region. The rules are chosen in the lobby, right after.')}</div>}
          <div className="tw-cols">
            {([0, 1] as const).map((part) => (
              <TwinSaves key={part} title={sideName(part)} who={whoIs(part)} slots={lists[part]} choice={choices[part]} onChoice={(c) => pick(part, c)} blockOf={(s) => stop(part, s, part === 1 ? c0 : null)} regions={link && part === 1 ? [regionOf(0, c0)] : regions} noRules={link}>
                {part === 1 && duo && (
                  <div className="tw-seg">
                    <Opt on={!lend} onClick={() => setLend(false)}>{tr('Ses parties', 'Their games')}</Opt>
                    <Opt on={lend} onClick={() => setLend(true)}>{tr('Prêter une des miennes', 'Lend one of mine')}</Opt>
                  </div>
                )}
              </TwinSaves>
            ))}
          </div>
          </>
        )}
        {step === 3 && <StepGo mode={mode} sides={[summary(0), summary(1)]} />}
      </HudScroll>
      <div className="hud-foot">
        <button type="button" tabIndex={-1} disabled={step === 0 || busy} onClick={() => go(step - 1)} className="hud-btn hud-ear-l rounded-xl bg-slate-800 px-5 py-2 text-sm font-semibold hover:bg-slate-700 disabled:opacity-30">
          {tr('← Précédent', '← Previous')}
        </button>
        <button type="button" tabIndex={-1} data-nav-default disabled={!canNext} onClick={() => (lastStep ? void launch() : go(step + 1))} className="hud-go hud-ear-r rounded-xl bg-[var(--accent)] px-6 py-2 text-sm font-semibold text-slate-950 disabled:opacity-40">
          {busy ? tr('Ouverture...', 'Opening...') : lastStep ? tr('Lancer', 'Launch') : tr('Suivant →', 'Next →')}
        </button>
      </div>
      {error && <Popup title={tr('Pas de lancement', 'Not launched')} text={error} onConfirm={() => setError(null)} />}
    </>
  )
}
