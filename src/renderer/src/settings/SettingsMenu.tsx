import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { HUD_PRESETS, RESOLUTIONS, SCALE_MODES, VIEW_ZOOMS, type WindowSettings } from '@shared/settings'
import MenuFrame from '../game/MenuFrame'
import logoUrl from '../assets/logo.jpg'
import ModernHealthBox from '../game/ModernHealthBox'
import KeysTab from './KeysTab'
import SaveTab from './SaveTab'
import TextTab from './TextTab'
import NetTab from './NetTab'
import SoundTab from './SoundTab'
import RunTab from './RunTab'
import LauncherFriends from '../LauncherFriends'
import type { RestartFn } from './RestartPanel'
import PerfSection from './PerfSection'
import { UI_THEMES } from './themes'
import { HUD_COLORS, getDisplay, getHud, saveDisplay, saveHud, subscribeDisplay } from './displayStore'
import { useMenuNav } from '../ui/useMenuNav'
import { tr } from '@shared/lang/tr'
import type { ReactNode } from 'react'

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
      { id: 'theme', label: tr('Style et couleurs', 'Style and colors'), help: tr('Couleur du HUD, cadres de combat', 'HUD color, battle boxes') },
      { id: 'display', label: tr('Écran', 'Screen'), help: tr('Fenêtre, image du jeu, zoom, performances', 'Window, game image, zoom, performance') },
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

const chip = (on: boolean): string =>
  `hud-btn rounded-xl px-3 py-1 text-sm ${on ? 'bg-[var(--accent)] text-slate-900' : 'bg-slate-700 text-slate-100 hover:bg-slate-600'}`

// Une carte de réglages : titre, petite explication, contenu.
function Section({ title, help, children }: { title: string; help?: string; children: ReactNode }) {
  return (
    <section className="hud-panel rounded-xl border border-slate-700 bg-slate-800/50 p-4">
      <h3 className="set-h mb-1 text-sm font-semibold">{title}</h3>
      {help && <p className="mb-3 text-xs text-slate-400">{help}</p>}
      {!help && <div className="mb-2" />}
      {children}
    </section>
  )
}

function DisplayTab() {
  const display = useSyncExternalStore(subscribeDisplay, getDisplay)
  const [win, setWin] = useState<WindowSettings | null>(null)

  useEffect(() => {
    void window.api.getWindow().then(setWin)
  }, [])

  const applyWindow = (next: WindowSettings): void => {
    setWin(next)
    void window.api.setWindow(next).then(setWin)
  }

  const sameSize = (w: number, h: number): boolean => win !== null && win.width === w && win.height === h

  return (
    <div className="space-y-3 text-sm">
      <Section title={tr('Fenêtre', 'Window')}>
        <div className="flex flex-wrap gap-2">
          {RESOLUTIONS.map((r) => (
            <button
              key={`${r.width}x${r.height}`}
              type="button"
              tabIndex={-1}
              disabled={win === null}
              className={chip(!!win && !win.fullscreen && sameSize(r.width, r.height))}
              onClick={(e) => {
                e.currentTarget.blur()
                if (win) applyWindow({ width: r.width, height: r.height, fullscreen: false })
              }}
            >
              {r.width} × {r.height}
            </button>
          ))}
        </div>
        <label className="mt-3 flex cursor-pointer items-center gap-2">
          <input
            type="checkbox"
            className="h-4 w-4 accent-[var(--accent)]"
            checked={win?.fullscreen ?? false}
            disabled={win === null}
            onChange={(e) => win && applyWindow({ ...win, fullscreen: e.target.checked })}
          />
          {tr('Plein écran', 'Fullscreen')}
        </label>
      </Section>

      <Section
        title={tr('Mise à l’échelle du jeu', 'Game scaling')}
        help={tr(
          'Taille d’origine du jeu : 240 × 160 pixels, agrandis pour remplir la fenêtre. S’applique tout de suite à la carte.',
          'Original game size: 240 × 160 pixels, enlarged to fill the window. Applies right away to the map.'
        )}
      >
        <div className="flex flex-wrap gap-2">
          {SCALE_MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              tabIndex={-1}
              title={m.help}
              className={chip(display.scaleMode === m.id)}
              onClick={(e) => {
                e.currentTarget.blur()
                saveDisplay({ ...display, scaleMode: m.id })
              }}
            >
              {m.label}
            </button>
          ))}
        </div>
        <p className="mt-2 text-xs text-slate-400">{SCALE_MODES.find((m) => m.id === display.scaleMode)?.help}</p>
        <label className="mt-3 flex cursor-pointer items-center gap-2">
          <input
            type="checkbox"
            className="h-4 w-4 accent-[var(--accent)]"
            checked={display.smooth}
            onChange={(e) => saveDisplay({ ...display, smooth: e.target.checked })}
          />
          {tr('Image lissée (décoché : gros pixels nets comme sur console)', 'Smoothed image (unchecked: big sharp pixels like on a console)')}
        </label>
      </Section>

      <Section
        title={tr('Zoom de la carte', 'Map zoom')}
        help={tr(
          'Voir plus large autour de votre personnage (la taille des sprites diminue). S’applique tout de suite.',
          'See a wider area around your character (sprites get smaller). Applies right away.'
        )}
      >
        <div className="flex flex-wrap gap-2">
          {VIEW_ZOOMS.map((z) => (
            <button
              key={z.value}
              type="button"
              tabIndex={-1}
              className={chip(display.viewZoom === z.value)}
              onClick={(e) => {
                e.currentTarget.blur()
                saveDisplay({ ...display, viewZoom: z.value })
              }}
            >
              {z.label}
            </button>
          ))}
        </div>
      </Section>

      <Section title={tr('Combat', 'Battle')}>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={display.showEffect} onChange={(e) => saveDisplay({ ...display, showEffect: e.target.checked })} />
          {tr(
            'Afficher l’efficacité des attaques (Neutre, Efficace, Super efficace, ×0 ×½ ×1 ×2 ×4)',
            'Show move effectiveness (Neutral, Effective, Super effective, ×0 ×½ ×1 ×2 ×4)'
          )}
        </label>
      </Section>

      <div className="hud-panel rounded-xl border border-slate-700 bg-slate-800/50 p-4">
        <PerfSection />
      </div>
    </div>
  )
}

function ThemeTab() {
  const display = useSyncExternalStore(subscribeDisplay, getDisplay)
  const setHud = (p: Partial<typeof display>): void => saveDisplay({ ...display, ...p })
  const colorInput = 'h-8 w-14 cursor-pointer rounded border border-slate-600 bg-transparent'
  const hud = useSyncExternalStore(subscribeDisplay, getHud)
  const box: 'hud' | 'za' | 'rom' = display.modernHud ? display.boxStyle : 'rom'
  const BOXES: { id: 'hud' | 'za' | 'rom'; label: string; help: string }[] = [
    { id: 'hud', label: 'HUD', help: tr('Même style que les menus : plaque sombre, équerres, barre graduée.', 'Same style as the menus: dark plate, corner brackets, graduated bar.') },
    { id: 'za', label: 'Z-A', help: tr('L’ancien cadre moderne : texte sur le décor, couleurs réglables.', 'The former modern box: text over the scene, adjustable colors.') },
    { id: 'rom', label: 'ROM', help: tr('Cadres et police du jeu d’origine.', 'Boxes and font from the original game.') }
  ]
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

      <Section title={tr('Cadres de combat', 'Battle boxes')} help={tr('Cadres de PV et bande de texte sous le combat.', 'HP boxes and the text strip under the battle.')}>
        <div className="grid grid-cols-3 gap-2">
          {BOXES.map((b) => (
            <button
              key={b.id}
              type="button"
              tabIndex={-1}
              aria-pressed={box === b.id}
              className={`hud-choice flex flex-col gap-1 rounded-xl border-2 px-3 py-2 text-left ${box === b.id ? 'border-[var(--accent)]' : 'border-slate-700 hover:border-slate-500'}`}
              onClick={(e) => {
                e.currentTarget.blur()
                setHud(b.id === 'rom' ? { modernHud: false } : { modernHud: true, boxStyle: b.id })
              }}
            >
              <span className="font-semibold">{b.label}</span>
              <span className="text-xs text-slate-400">{b.help}</span>
            </button>
          ))}
        </div>
        {box !== 'rom' && (
          <div className="mt-4 space-y-3 text-slate-300">
            {box === 'za' && (
              <>
                <div className="flex flex-wrap gap-2">
                  {HUD_PRESETS.map((p) => (
                    <button
                      key={p.name}
                      type="button"
                      tabIndex={-1}
                      className={chip(display.hudBg === p.bg && display.hudBorder === p.border && display.hudText === p.text)}
                      onClick={(e) => {
                        e.currentTarget.blur()
                        setHud({ hudBg: p.bg, hudBorder: p.border, hudText: p.text })
                      }}
                    >
                      {p.name}
                    </button>
                  ))}
                </div>
                <div className="flex flex-wrap gap-6">
                  <label className="flex items-center gap-2">
                    {tr('Fond', 'Background')}
                    <input type="color" value={display.hudBg} onChange={(e) => setHud({ hudBg: e.target.value })} className={colorInput} />
                  </label>
                  <label className="flex items-center gap-2">
                    {tr('Bordure', 'Border')}
                    <input type="color" value={display.hudBorder} onChange={(e) => setHud({ hudBorder: e.target.value })} className={colorInput} />
                  </label>
                  <label className="flex items-center gap-2">
                    {tr('Texte', 'Text')}
                    <input type="color" value={display.hudText} onChange={(e) => setHud({ hudText: e.target.value })} className={colorInput} />
                  </label>
                </div>
              </>
            )}
            <label className="flex flex-col gap-1">
              {tr('Taille des cadres :', 'Box size:')} {Math.round(display.hudScale * 100)} %
              <input
                type="range"
                min={60}
                max={160}
                step={5}
                value={Math.round(display.hudScale * 100)}
                onChange={(e) => setHud({ hudScale: Number(e.target.value) / 100 })}
                className="w-64"
              />
            </label>
            <div className="w-72 rounded bg-gradient-to-b from-sky-200 to-emerald-200 p-3">
              <ModernHealthBox side="player" mon={{ name: tr('Salamèche', 'Charmander'), level: 17, hp: 28, maxHp: 40, status: 'brn', expPct: 0.4, gender: 'M' }} />
            </div>
          </div>
        )}
      </Section>
    </div>
  )
}

interface Props {
  onClose: () => void
  initialTab?: Tab
  onRestart?: RestartFn // en jeu : recommencer la run (Partie)
  onInvite?: (name: string) => Promise<string> // en jeu : inviter un ami dans la partie (Amis)
}

// Menu Paramètres : touches, affichage (fenêtre et échelle), texte des dialogues, thème de l'interface.
export default function SettingsMenu({ onClose, initialTab = 'keys', onRestart, onInvite }: Props) {
  const [tab, setTab] = useState<Tab>(initialTab)

  // Clavier : flèches = bouton voisin, Entrée = cliquer, Échap / X / Retour arrière = fermer.
  // Pendant la saisie d'une touche, « Touches » prend tout le clavier (voir KeysTab).
  const ref = useRef<HTMLDivElement>(null)
  useMenuNav(ref, { priority: 5, onBack: onClose })

  const all = groups().flatMap((g) => g.tabs)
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
          {groups().map((g) => (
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
            {tab === 'display' && <DisplayTab />}
            {tab === 'text' && <div className="hud-panel rounded-xl border border-slate-700 bg-slate-800/50 p-4"><TextTab /></div>}
            {tab === 'theme' && <ThemeTab />}
            {tab === 'net' && <div className="hud-panel rounded-xl border border-slate-700 bg-slate-800/50 p-4"><NetTab /></div>}
            {tab === 'sound' && <SoundTab />}
            {tab === 'save' && <div className="hud-panel rounded-xl border border-slate-700 bg-slate-800/50 p-4"><SaveTab /></div>}
            {tab === 'friends' && <div className="hud-panel rounded-xl border border-slate-700 bg-slate-800/50 p-4"><LauncherFriends onInvite={onInvite} /></div>}
            {tab === 'run' && <div className="hud-panel rounded-xl border border-slate-700 bg-slate-800/50 p-4"><RunTab onRestart={onRestart} /></div>}
          </div>
        </div>
      </div>
    </MenuFrame>
  )
}
