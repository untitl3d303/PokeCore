// Réglage « Cadres et dialogues » : de quel jeu viennent boîtes de PV, menu et texte du combat, dialogues et menus de
// choix, police comprise.
import { useEffect, useState, useSyncExternalStore } from 'react'
import { framesChoice, framesSettings, type FramePackView, type FramesChoice } from '@shared/framePack'
import { tr } from '@shared/lang/tr'
import { HUD_SCALE_MAX, HUD_SCALE_MIN } from '@shared/settings'
import ModernHealthBox from '../game/ModernHealthBox'
import { AddDsButton } from './DsWarning'
import FrameSection from './FrameSection'
import { getDisplay, saveDisplay, subscribeDisplay } from './displayStore'
import { chip, Section } from './Section'

const MISSING = (): string => tr('Il manque la ROM de ce jeu.', 'This game’s ROM is missing.')

export default function FramePackSection() {
  const display = useSyncExternalStore(subscribeDisplay, getDisplay)
  const [view, setView] = useState<FramePackView | null>(null)
  const refresh = (): void => void window.api.framePackView().then(setView)
  useEffect(refresh, [])
  const options = view?.options ?? []
  const stored = framesChoice(display)
  // jeu choisi dont la ROM a disparu : « comme le jeu » est ce qui s'affiche
  const chosen: FramesChoice = options.some((o) => o.id === stored && o.denied) ? 'game' : stored
  const choices: { id: FramesChoice; title: string; denied: 'rom' | null }[] = [
    { id: 'hud', title: 'HUD', denied: null },
    { id: 'game', title: tr('Comme le jeu', 'Like the game'), denied: null },
    ...options
  ]
  const blocked = options.filter((o) => o.denied)
  return (
    <Section
      title={tr('Cadres et dialogues', 'Frames and dialogue')}
      help={tr(
        'Boîtes de PV, menu et boîte de texte du combat, dialogues et menus de choix, avec la police : tous du même style. HUD = celui des menus ; Comme le jeu = le jeu joué ; sinon le jeu choisi, lu dans sa ROM. Équipe, Sac, PC, boutiques et menu de la carte ne changent pas.',
        'HP boxes, battle menu and text box, dialogue and choice menus, with their font: all in one style. HUD = the style of the menus; Like the game = the game you play; otherwise the chosen game, read from its ROM. Team, Bag, PC, shops and the map menu do not change.'
      )}
    >
      <div className="flex flex-wrap items-center gap-2">
        {choices.map((c) => (
          <button
            key={c.id}
            type="button"
            tabIndex={-1}
            aria-pressed={chosen === c.id}
            disabled={c.denied !== null}
            title={c.denied ? MISSING() : undefined}
            className={`${chip(chosen === c.id)} disabled:opacity-40`}
            onClick={(e) => {
              e.currentTarget.blur()
              saveDisplay({ ...display, ...framesSettings(c.id) })
            }}
          >
            {c.title}
          </button>
        ))}
        {options.some((o) => o.id === 'unys' && o.denied) && <AddDsButton onDone={refresh} />}
      </div>
      {blocked.length > 0 && (
        <p className="mt-2 text-xs text-slate-400">
          {blocked.map((o) => o.title).join(', ')}
          {tr(' : ', ': ')}
          {MISSING()}
        </p>
      )}
      {chosen !== 'hud' && <FrameSection key={chosen} />}
      {chosen === 'hud' && (
        <div className="mt-4 space-y-3 text-slate-300">
          <label className="flex flex-col gap-1">
            {tr('Taille des cadres :', 'Box size:')} {Math.round(display.hudScale * 100)} %
            <input
              type="range"
              min={HUD_SCALE_MIN * 100}
              max={HUD_SCALE_MAX * 100}
              step={5}
              value={Math.round(display.hudScale * 100)}
              onChange={(e) => saveDisplay({ ...display, hudScale: Number(e.target.value) / 100 })}
              className="w-64"
            />
          </label>
          <div className="w-72 rounded bg-gradient-to-b from-sky-200 to-emerald-200 p-3">
            <ModernHealthBox side="player" mon={{ name: tr('Salamèche', 'Charmander'), level: 17, hp: 28, maxHp: 40, status: 'brn', expPct: 0.4, gender: 'M' }} />
          </div>
        </div>
      )}
    </Section>
  )
}
