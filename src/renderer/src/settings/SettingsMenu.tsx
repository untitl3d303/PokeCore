import { useRef, useState, useSyncExternalStore } from 'react'
import MenuFrame from '../game/MenuFrame'
import logoUrl from '../assets/logo.jpg'
import KeysTab from './KeysTab'
import SaveTab from './SaveTab'
import TextTab from './TextTab'
import NetTab from './NetTab'
import SoundTab from './SoundTab'
import RunTab from './RunTab'
import BirthdaySection from './BirthdaySection'
import LauncherFriends from '../LauncherFriends'
import type { RestartFn } from './RestartPanel'
import GraphicsTab from './GraphicsTab'
import FramePackSection from './FramePackSection'
import FollowSection from './FollowSection'
import BattleStyleSection from './BattleStyleSection'
import { Section, chip } from './Section'
import { UI_THEMES } from './themes'
import { HUD_COLORS, getDisplay, getHud, saveDisplay, saveHud, subscribeDisplay } from './displayStore'
import { useMenuNav } from '../ui/useMenuNav'
import { tr } from '@shared/lang/tr'

type Tab = 'keys' | 'display' | 'text' | 'theme' | 'save' | 'run' | 'net' | 'sound' | 'friends'

// Onglets rangés par familles (colonne de gauche). Rien n'a été retiré, seulement regroupé.
const groups = (): { name: string; tabs: { id: Tab; label: string; help: string }[] }[] => [
  {
    name: tr('Contrôles', 'Controls'),
    tabs: [{ id: 'keys', label: tr('Touches et manette', 'Keys and controller'), help: tr('Clavier et manette', 'Keyboard and controller') }]
  },
  {
    name: tr('Apparence', 'Appearance'),
    tabs: [
      { id: 'theme', label: tr('Style et couleurs', 'Style and colors'), help: tr('Couleur du HUD, cadres, style des combats', 'HUD color, frames, battle style') },
      { id: 'display', label: tr('Graphismes', 'Graphics'), help: tr('Qualité de l’image, fenêtre, performances', 'Image quality, window, performance') },
      { id: 'text', label: tr('Texte et langue', 'Text and language'), help: tr('Dialogues et langue', 'Dialogues and language') }
    ]
  },
  {
    name: tr('Jeu', 'Game'),
    tabs: [
      { id: 'run', label: tr('Partie', 'Game'), help: tr('Règles, niveau maximum, recommencer la run', 'Rules, level cap, restart the run') },
      { id: 'save', label: tr('Sauvegarde', 'Save'), help: tr('Sauvegarder, recharger, signaler un bug', 'Save, reload, report a bug') }
    ]
  },
  {
    name: tr('Son et réseau', 'Sound and network'),
    tabs: [
      { id: 'sound', label: tr('Son', 'Sound'), help: tr('Volume général, musique et effets', 'Master, music and effects volume') },
      { id: 'friends', label: tr('Amis', 'Friends'), help: tr('Ajouter un ami, accepter une demande, inviter', 'Add a friend, accept a request, invite') },
      { id: 'net', label: tr('Réseau', 'Network'), help: tr('Serveur et relais pour le multi', 'Server and relay for multiplayer') }
    ]
  }
]

function ThemeTab() {
  const display = useSyncExternalStore(subscribeDisplay, getDisplay)
  const setHud = (p: Partial<typeof display>): void => saveDisplay({ ...display, ...p })
  const hud = useSyncExternalStore(subscribeDisplay, getHud)
  return (
    <div className="space-y-3 text-sm">
      <Section title={tr('Couleur de l’interface', 'Interface color')} help={tr('Couleur des traits, boutons et cadres (menus et combat).', 'Color of lines, buttons and frames (menus and battles).')}>
        <div className="flex flex-wrap gap-2">
          {HUD_COLORS.map((c) => (
            <button key={c.id} type="button" tabIndex={-1} className={`${chip(hud.color === c.id)} flex items-center gap-2`} onClick={(e) => { e.currentTarget.blur(); saveHud({ color: c.id }) }}>
              <span className="inline-block h-3 w-3 rounded-full" style={{ background: c.accent, boxShadow: `0 0 6px ${c.accent}` }} />
              {tr(c.fr, c.en)}
            </button>
          ))}
        </div>
      </Section>

      <FramePackSection />

      <FollowSection />

      <Section title={tr('Combat', 'Battle')}>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={display.showEffect} onChange={(e) => setHud({ showEffect: e.target.checked })} />
          {tr(
            'Afficher l’efficacité des attaques (Neutre, Efficace, Super efficace, ×0 ×½ ×1 ×2 ×4)',
            'Show move effectiveness (Neutral, Effective, Super effective, ×0 ×½ ×1 ×2 ×4)'
          )}
        </label>
      </Section>

      <BattleStyleSection />
    </div>
  )
}

interface Props {
  onClose: () => void
  initialTab?: Tab
  onRestart?: RestartFn // en jeu : recommencer la run (Partie)
  onInvite?: (name: string) => Promise<string> // en jeu : inviter un ami dans la partie (Amis)
  inGame?: boolean // Partie et Sauvegarde seulement en jeu (cachées au lanceur et au salon, step 574)
}

// Menu Paramètres : touches, graphismes, texte des dialogues, thème de l'interface.
export default function SettingsMenu({ onClose, initialTab = 'keys', onRestart, onInvite, inGame = false }: Props) {
  const [tab, setTab] = useState<Tab>(initialTab)

  // Clavier : flèches = bouton voisin, Entrée = cliquer, Échap / X / Retour arrière = fermer.
  // Pendant la saisie d'une touche, « Touches » prend tout le clavier (voir KeysTab).
  const ref = useRef<HTMLDivElement>(null)
  useMenuNav(ref, { priority: 5, onBack: onClose })

  const shown = groups()
    .map((g) => ({ ...g, tabs: g.tabs.filter((t) => inGame || (t.id !== 'run' && t.id !== 'save')) }))
    .filter((g) => g.tabs.length > 0)
  const all = shown.flatMap((g) => g.tabs)
  const curTab = all.find((t) => t.id === tab) ?? all[0]
  const tabBtn = (t: { id: Tab; label: string }) => (
    <button
      key={t.id}
      type="button"
      tabIndex={-1}
      aria-pressed={tab === t.id}
      className={`hud-seg w-full rounded-xl px-3 py-1.5 text-left text-sm ${tab === t.id ? 'bg-[var(--accent)] font-semibold text-slate-900' : 'text-slate-300 hover:bg-slate-700'}`}
      onClick={(e) => {
        e.currentTarget.blur()
        setTab(t.id)
      }}
    >
      {t.label}
    </button>
  )

  return (
    <MenuFrame z={30} className="gap-0 overflow-hidden p-0">
      <div ref={ref} className="flex min-h-0 flex-1">
        {/* Colonne de gauche : familles de réglages */}
        <nav className="flex w-52 shrink-0 flex-col gap-1 overflow-y-auto border-r border-slate-700 p-4">
          <h2 className="hud-title mb-3 flex items-center gap-2 text-base font-semibold text-[var(--accent)]">
            <span className="hud-logo block h-8 w-8 shrink-0 overflow-hidden rounded-full">
              <img src={logoUrl} alt="" className="h-full w-full scale-[1.37] object-cover" />
            </span>
            {tr('Paramètres', 'Settings')}
          </h2>
          {shown.map((g) => (
            <div key={g.name} className="mb-2 flex flex-col gap-1">
              <div className="set-h px-1 text-[10px] font-semibold text-slate-500">{g.name}</div>
              {g.tabs.map(tabBtn)}
            </div>
          ))}
          <div className="flex-1" />
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur()
              onClose()
            }}
            className="hud-go mt-3 w-full rounded-xl bg-[var(--accent)] px-3 py-1.5 font-semibold text-slate-900 hover:brightness-110"
          >
            {tr('Fermer', 'Close')}
          </button>
        </nav>
        {/* À droite : l'onglet choisi */}
        <div className="flex min-w-0 flex-1 flex-col">
          <div className="border-b border-slate-700 px-5 pb-3 pt-4">
            <div className="set-h text-lg font-semibold">{curTab.label}</div>
            <div className="text-xs text-slate-400">{curTab.help}</div>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden p-5">
            {tab === 'keys' && <div className="hud-panel rounded-xl border border-slate-700 bg-slate-800/50 p-4"><KeysTab onClose={onClose} /></div>}
            {tab === 'display' && <GraphicsTab />}
            {tab === 'text' && <div className="hud-panel rounded-xl border border-slate-700 bg-slate-800/50 p-4"><TextTab /></div>}
            {tab === 'theme' && <ThemeTab />}
            {tab === 'net' && <div className="hud-panel rounded-xl border border-slate-700 bg-slate-800/50 p-4"><NetTab /></div>}
            {tab === 'sound' && <SoundTab />}
            {tab === 'save' && <div className="hud-panel rounded-xl border border-slate-700 bg-slate-800/50 p-4"><SaveTab /></div>}
            {tab === 'friends' && <div className="hud-panel rounded-xl border border-slate-700 bg-slate-800/50 p-4"><LauncherFriends onInvite={onInvite} /></div>}
            {tab === 'run' && <><div className="hud-panel rounded-xl border border-slate-700 bg-slate-800/50 p-4"><RunTab onRestart={onRestart} /></div><div className="mt-4"><BirthdaySection /></div></>}
          </div>
        </div>
      </div>
    </MenuFrame>
  )
}
