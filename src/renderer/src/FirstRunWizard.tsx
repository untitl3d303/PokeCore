import { useEffect, useState, useSyncExternalStore } from 'react'
import { APP_NAME } from '@shared/constants'
import type { RomEntry } from '@shared/rom'
import { gpuModesFor, type PerfStatus } from '@shared/perf'
import { USERNAME_MAX, USERNAME_MIN, isValidUsername, normalizeUsername } from '@shared/coop/netProtocol'
import type { BattleUi } from '@shared/battleUi'
import type { BattleMon } from '@shared/battle'
import { NoticeLine, RomRow, pickRom, type Notice } from './LauncherRoms'
import { PRESETS, getBindings, saveBindings } from './game/controls'
import PadSection from './settings/PadSection'
import CharacterPanel from './CharacterPanel'
import HealthBox from './game/HealthBox'
import ModernHealthBox from './game/ModernHealthBox'
import { getDisplay, saveDisplay, subscribeDisplay } from './settings/displayStore'
import { connectNetwork } from './net/session'
import { tr } from '@shared/lang/tr'
import type { Lang } from '@shared/lang'
import { chooseLang, getLangState, subscribeLang } from './settings/langStore'
import HudFrame from './ui/HudFrame'

// Assistant du premier lancement : une petite fenêtre carrée, un réglage par page.
// Tout se change plus tard dans les réglages ; ici on aide juste à démarrer.
const DONE_KEY = 'pokecoop-setup-done'

export function isSetupDone(): boolean {
  try {
    return localStorage.getItem(DONE_KEY) === '1'
  } catch {
    return true // pas de stockage : on n'embête pas le joueur à chaque lancement
  }
}

function markSetupDone(): void {
  try {
    localStorage.setItem(DONE_KEY, '1')
  } catch {
    // stockage indisponible
  }
}

const STEPS = ['lang', 'rom', 'keys', 'gpu', 'name', 'char', 'ui'] as const
type StepId = (typeof STEPS)[number]

const stepTitle = (id: StepId): string =>
  ({
    lang: tr('Langue', 'Language'),
    rom: 'ROM',
    keys: tr('Contrôles', 'Controls'),
    gpu: tr('Graphismes', 'Graphics'),
    name: tr('Nom en ligne', 'Online name'),
    char: tr('Personnage', 'Character'),
    ui: tr('Interface', 'Interface')
  })[id]

const card = (on: boolean): string =>
  `flex flex-col items-start gap-1 rounded-xl border-2 p-3 text-left text-sm ${on ? 'border-[var(--accent)] bg-slate-800' : 'border-slate-700 bg-slate-900 hover:border-slate-500'}`

// Langue des menus et de l'interface ; les dialogues et les noms restent ceux de la ROM.
function LangStep() {
  const st = useSyncExternalStore(subscribeLang, getLangState)
  // Pas encore choisi : on propose la langue du système.
  useEffect(() => {
    if (getLangState().setting === 'auto') void chooseLang(navigator.language.toLowerCase().startsWith('fr') ? 'fr' : 'en')
  }, [])
  const opts: { id: Lang; title: string; help: string }[] = [
    { id: 'en', title: 'English', help: 'Menus and interface in English.' },
    { id: 'fr', title: 'Français', help: 'Menus et interface en français.' }
  ]
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-slate-300">
        {tr(
          "Langue des menus et de l'interface. Les dialogues et les noms du jeu restent dans la langue de ta ROM.",
          'Language of menus and interface. In-game dialogue and names stay in your ROM\'s language.'
        )}
      </p>
      <div className="grid grid-cols-2 gap-2">
        {opts.map((o) => (
          <button key={o.id} type="button" className={card(st.setting === o.id)} onClick={() => void chooseLang(o.id)}>
            <span className="font-semibold">{o.title}</span>
            <span className="text-xs text-slate-400">{o.help}</span>
          </button>
        ))}
      </div>
    </div>
  )
}

function RomStep({ onOk }: { onOk: (ok: boolean) => void }) {
  const [list, setList] = useState<RomEntry[]>([])
  const [notice, setNotice] = useState<Notice>(null)
  const [busy, setBusy] = useState(false)
  const refresh = (): void => {
    void window.api.romEntries().then((l) => {
      setList(l)
      onOk(l.some((e) => e.status === 'ok'))
    })
  }
  useEffect(refresh, [])
  async function choose(): Promise<void> {
    setBusy(true)
    const r = await pickRom()
    setBusy(false)
    setNotice(r.notice)
    refresh()
  }
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-slate-300">
        {tr('Choisis ta ROM de ', 'Choose your ')}
        <strong>{tr('{#Mon} Rouge Feu ou Vert Feuille', '{#Mon} FireRed or LeafGreen')}</strong>
        {tr(
          " (fichier .gba). Images, sons et histoire sont lus dedans : elle reste chez toi et n'est jamais copiée.",
          ' ROM (.gba file). Graphics, sounds and story are read from it: it stays on your computer and is never copied.'
        )}
      </p>
      {list.map((e) => (
        <RomRow key={e.region} e={e} />
      ))}
      <button type="button" disabled={busy} onClick={() => void choose()} className="self-start rounded-xl bg-[var(--accent)] px-5 py-2 text-sm font-semibold text-slate-950 disabled:opacity-50">
        {busy ? tr('Lecture...', 'Reading...') : list.some((e) => e.status === 'ok') ? tr('Ajouter / changer de ROM', 'Add / change ROM') : tr('Choisir ma ROM', 'Choose my ROM')}
      </button>
      <NoticeLine notice={notice} />
      <p className="text-xs text-slate-400">
        {tr(
          'Acceptées : Rouge Feu FR/USA (BPRF, BPRE) ou Vert Feuille FR/USA (BPGF, BPGE). Émeraude plus tard.',
          'Accepted: FireRed FR/USA (BPRF, BPRE) or LeafGreen FR/USA (BPGF, BPGE). Emerald later.'
        )}
      </p>
    </div>
  )
}

function KeysStep() {
  const up = getBindings().up.code
  const [mode, setMode] = useState<'azerty' | 'qwerty' | 'pad'>(up === PRESETS.qwerty.up.code ? 'qwerty' : 'azerty')
  const pick = (m: 'azerty' | 'qwerty' | 'pad'): void => {
    setMode(m)
    if (m !== 'pad') saveBindings({ ...PRESETS[m] })
  }
  const opts = [
    { id: 'azerty', title: tr('Clavier AZERTY', 'AZERTY keyboard'), help: tr('Z Q S D pour marcher (claviers français).', 'Z Q S D to walk (French keyboards).') },
    { id: 'qwerty', title: tr('Clavier QWERTY', 'QWERTY keyboard'), help: tr('W A S D pour marcher (claviers anglais).', 'W A S D to walk (English keyboards).') },
    { id: 'pad', title: tr('Manette', 'Gamepad'), help: tr('Branche-la et appuie sur un bouton.', 'Plug it in and press a button.') }
  ] as const
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-slate-300">
        {tr('Comment veux-tu jouer ? Espace = A (parler, valider), B = retour / courir.', 'How do you want to play? Space = A (talk, confirm), B = back / run.')}
      </p>
      <div className="grid grid-cols-3 gap-2">
        {opts.map((o) => (
          <button key={o.id} type="button" className={card(mode === o.id)} onClick={() => pick(o.id)}>
            <span className="font-semibold">{o.title}</span>
            <span className="text-xs text-slate-400">{o.help}</span>
          </button>
        ))}
      </div>
      {mode === 'pad' && <PadSection />}
    </div>
  )
}

function GpuStep({ st, onChange }: { st: PerfStatus | null; onChange: (s: PerfStatus) => void }) {
  if (!st) return <p className="text-sm text-slate-400">{tr('Chargement...', 'Loading...')}</p>
  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm text-slate-300">
        {tr(
          "L'« API graphique » est la façon dont le jeu parle à ta carte graphique. Auto marche presque partout ; change seulement si l'image saccade ou reste noire.",
          'The "graphics API" is how the game talks to your graphics card. Auto works almost everywhere; only change it if the picture stutters or stays black.'
        )}
      </p>
      {gpuModesFor(st.platform).map((m) => (
        <button key={m.id} type="button" className={card(st.saved.gpu === m.id)} onClick={() => void window.api.setPerf({ ...st.saved, gpu: m.id }).then(onChange)}>
          <span className="font-semibold">{m.label}</span>
          <span className="text-xs text-slate-400">{m.help}</span>
        </button>
      ))}
      {st.saved.gpu !== st.active.gpu && <p className="text-xs text-amber-300">{tr('Appliqué au redémarrage (fait automatiquement à la fin).', 'Applied on restart (done automatically at the end).')}</p>}
    </div>
  )
}

function NameStep({ saved, value, setValue, error }: { saved: string; value: string; setValue: (v: string) => void; error: string }) {
  if (saved) {
    return (
      <p className="text-sm text-slate-300">
        {tr('Ton nom en ligne est ', 'Your online name is ')}
        <strong className="text-[var(--accent)]">{saved}</strong>
        {tr(". Il ne change plus : c'est par lui que tes amis te trouvent.", '. It can no longer change: it is how your friends find you.')}
      </p>
    )
  }
  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm text-slate-300">
        {tr(
          "Ton nom en ligne sert à tes amis pour t'inviter. Il est définitif. (Ton nom de dresseur, lui, se choisit dans le jeu.)",
          'Your online name lets your friends invite you. It is permanent. (Your trainer name is chosen in the game.)'
        )}
      </p>
      <input
        autoFocus
        value={value}
        maxLength={USERNAME_MAX}
        onChange={(e) => setValue(e.target.value)}
        placeholder={tr('ex. sacha42', 'e.g. ash42')}
        className="rounded-xl border-2 border-slate-600 bg-slate-900 px-3 py-2 text-sm outline-none focus:border-[var(--accent)]"
      />
      <p className="text-xs text-slate-400">
        {tr(`${USERNAME_MIN} à ${USERNAME_MAX} caractères : lettres, chiffres, - et _.`, `${USERNAME_MIN} to ${USERNAME_MAX} characters: letters, digits, - and _.`)}
      </p>
      {error && <p className="text-sm text-red-300">{error}</p>}
    </div>
  )
}

const SAMPLE: BattleMon = { name: 'PIKACHU', level: 12, hp: 23, maxHp: 34, gender: 'M', expPct: 0.4 }

function UiStep() {
  const modern = useSyncExternalStore(subscribeDisplay, () => getDisplay().modernHud)
  const [ui, setUi] = useState<BattleUi | null>(null)
  useEffect(() => {
    void window.api.getBattleUi().then(setUi).catch(() => undefined)
  }, [])
  const set = (v: boolean): void => saveDisplay({ ...getDisplay(), modernHud: v })
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-slate-300">
        {tr('Quels cadres veux-tu en combat ? Exemple ci-dessous avec un {#Mon}.', 'Which battle boxes do you want? Example below with a {#Mon}.')}
      </p>
      <div className="grid grid-cols-2 gap-3">
        <button type="button" className={card(!modern)} onClick={() => set(false)}>
          <span className="font-semibold">{tr('Comme la ROM', 'Like the ROM')}</span>
          <span className="text-xs text-slate-400">{tr("Cadres et police du jeu d'origine.", "The original game's boxes and font.")}</span>
          <div className="mt-2 w-full" style={{ imageRendering: 'pixelated' }}>
            {ui ? <HealthBox mon={SAMPLE} side="player" ui={ui} /> : <span className="text-xs text-slate-500">{tr("ROM nécessaire pour l'aperçu", 'ROM needed for the preview')}</span>}
          </div>
        </button>
        <button type="button" className={card(modern)} onClick={() => set(true)}>
          <span className="font-semibold">{tr('Moderne', 'Modern')}</span>
          <span className="text-xs text-slate-400">{tr('Plus lisible, PV en %, couleurs réglables.', 'Easier to read, HP in %, adjustable colors.')}</span>
          <div className="mt-2 w-full">
            <ModernHealthBox mon={SAMPLE} side="player" />
          </div>
        </button>
      </div>
    </div>
  )
}

export default function FirstRunWizard({ onDone }: { onDone: () => void }) {
  const [step, setStep] = useState(0)
  const [romOk, setRomOk] = useState(false)
  const [perf, setPerf] = useState<PerfStatus | null>(null)
  const [savedName, setSavedName] = useState('')
  const [name, setName] = useState('')
  const [nameErr, setNameErr] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    void window.api.getPerf().then(setPerf)
    void window.api.getProfile().then((p) => setSavedName(p.username))
  }, [])

  // Nom en ligne : on essaie de se connecter avec, pour savoir s'il est libre ; sans réseau, on le garde quand même.
  async function confirmName(): Promise<boolean> {
    if (savedName) return true
    const n = normalizeUsername(name)
    if (!isValidUsername(n)) {
      setNameErr(tr('Nom invalide.', 'Invalid name.'))
      return false
    }
    setBusy(true)
    const res = await connectNetwork(n)
    setBusy(false)
    if (res === 'name-taken') {
      setNameErr(tr('Ce nom est déjà pris, essaie un autre.', 'This name is taken, try another one.'))
      return false
    }
    const p = await window.api.setProfile({ username: n })
    setSavedName(p.username)
    return true
  }

  async function next(): Promise<void> {
    if (STEPS[step] === 'name' && !(await confirmName())) return
    if (step < STEPS.length - 1) {
      setStep(step + 1)
      return
    }
    markSetupDone()
    if (perf && perf.saved.gpu !== perf.active.gpu) window.api.relaunch()
    else onDone()
  }

  const id = STEPS[step]
  const title = stepTitle(id)
  const canNext = !busy && (id !== 'name' || !!savedName || isValidUsername(normalizeUsername(name)))

  return (
    <div className="hud-bg relative flex h-full w-full items-center justify-center overflow-hidden bg-slate-900 p-4 text-slate-100">
      <HudFrame />
      <div className="hud-menu relative flex aspect-square w-full max-w-[560px] flex-col gap-4 rounded-2xl border-2 border-slate-700 bg-slate-950/80 p-6" style={{ maxHeight: 'calc(100vh - 2rem)' }}>
        <div className="flex items-center justify-between">
          <h1 className="text-lg font-semibold text-[var(--accent)]">{tr(`Bienvenue dans ${APP_NAME}`, `Welcome to ${APP_NAME}`)}</h1>
          <span className="text-xs text-slate-400">
            {step + 1} / {STEPS.length}
          </span>
        </div>
        <div className="flex gap-1">
          {STEPS.map((s, i) => (
            <div key={s} className={`h-1 flex-1 rounded-full ${i <= step ? 'bg-[var(--accent)]' : 'bg-slate-700'}`} />
          ))}
        </div>
        <h2 className="font-semibold">{title}</h2>
        <div className="min-h-0 flex-1 overflow-y-auto pr-1">
          {id === 'lang' && <LangStep />}
          {id === 'rom' && <RomStep onOk={setRomOk} />}
          {id === 'keys' && <KeysStep />}
          {id === 'gpu' && <GpuStep st={perf} onChange={setPerf} />}
          {id === 'name' && <NameStep saved={savedName} value={name} setValue={(v) => { setName(v); setNameErr('') }} error={nameErr} />}
          {id === 'char' && <CharacterPanel autoSave />}
          {id === 'ui' && <UiStep />}
        </div>
        <div className="flex items-center gap-2">
          {step > 0 && (
            <button type="button" onClick={() => setStep(step - 1)} className="rounded-xl bg-slate-800 px-4 py-2 text-sm hover:bg-slate-700">
              {tr('Retour', 'Back')}
            </button>
          )}
          <span className="flex-1 text-xs text-slate-500">{tr('Tout se change plus tard dans les réglages.', 'Everything can be changed later in the settings.')}</span>
          {id === 'rom' && !romOk && (
            <button type="button" onClick={() => setStep(step + 1)} className="rounded-xl bg-slate-800 px-4 py-2 text-sm hover:bg-slate-700">
              {tr('Plus tard', 'Later')}
            </button>
          )}
          <button
            type="button"
            disabled={!canNext || (id === 'rom' && !romOk)}
            onClick={() => void next()}
            className="rounded-xl bg-[var(--accent)] px-5 py-2 text-sm font-semibold text-slate-950 disabled:opacity-40"
          >
            {busy ? tr('Vérification...', 'Checking...') : step === STEPS.length - 1 ? tr('Terminer', 'Finish') : tr('Suivant', 'Next')}
          </button>
        </div>
      </div>
    </div>
  )
}
