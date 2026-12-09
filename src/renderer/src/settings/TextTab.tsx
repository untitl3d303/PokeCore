import { useSyncExternalStore } from 'react'
import { DialogFrame } from '../game/DialogBox'
import {
  THEMES,
  getDialogStyle,
  saveDialogStyle,
  subscribeStyle,
  type DialogStyle
} from '../game/dialogStyle'
import { LANG_SETTINGS, langLabel } from '@shared/lang'
import { tr } from '@shared/lang/tr'
import { getLangState, saveLangSetting, subscribeLang } from './langStore'

// Onglet « Texte » des paramètres : thème, taille et vitesse des dialogues.
export default function TextTab() {
  const style = useSyncExternalStore(subscribeStyle, getDialogStyle)
  const lang = useSyncExternalStore(subscribeLang, getLangState)

  const patch = (p: Partial<DialogStyle>): void => saveDialogStyle({ ...style, ...p })

  return (
    <div>

        <div className="mb-4 flex flex-wrap gap-2">
          {Object.entries(THEMES).map(([id, t]) => (
            <button
              key={id}
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur()
                patch({ theme: id, bg: t.bg, border: t.border, text: t.text })
              }}
              className={`rounded-lg px-3 py-1 text-sm ${
                style.theme === id ? 'bg-[var(--accent)] text-slate-900' : 'bg-slate-700 hover:bg-slate-600'
              }`}
            >
              {t.name}
            </button>
          ))}
        </div>

        <div className="mb-4 grid grid-cols-3 gap-3 text-sm">
          <label className="flex flex-col gap-1">
            {tr('Fond', 'Background')}
            <input
              type="color"
              value={style.bg}
              onChange={(e) => patch({ theme: 'perso', bg: e.target.value })}
            />
          </label>
          <label className="flex flex-col gap-1">
            {tr('Bordure', 'Border')}
            <input
              type="color"
              value={style.border}
              onChange={(e) => patch({ theme: 'perso', border: e.target.value })}
            />
          </label>
          <label className="flex flex-col gap-1">
            {tr('Texte', 'Text')}
            <input
              type="color"
              value={style.text}
              onChange={(e) => patch({ theme: 'perso', text: e.target.value })}
            />
          </label>
        </div>

        <label className="mb-3 flex flex-col gap-1 text-sm">
          {tr('Taille du texte :', 'Text size:')} {style.fontSize}
          <input
            type="range"
            min={16}
            max={34}
            value={style.fontSize}
            onChange={(e) => patch({ fontSize: Number(e.target.value) })}
          />
        </label>

        <label className="mb-4 flex flex-col gap-1 text-sm">
          {tr(`Délai par lettre : ${style.speed} ms (plus petit = plus rapide)`, `Delay per letter: ${style.speed} ms (smaller = faster)`)}
          <input
            type="range"
            min={5}
            max={80}
            value={style.speed}
            onChange={(e) => patch({ speed: Number(e.target.value) })}
          />
        </label>

        <DialogFrame
          style={style}
          text={tr('Salut ! Bienvenue dans le monde des {#Mon} !', 'Hi! Welcome to the world of {#Mon}!')}
          waiting={true}
        />

        <div className="mt-5 text-sm">
          <p className="mb-1">{tr("Langue de l'interface (menus, combats, Sac, évolutions)", 'Interface language (menus, battles, Bag, evolutions)')}</p>
          <div className="mb-1 flex flex-wrap gap-2">
            {LANG_SETTINGS.map((id) => (
              <button
                key={id}
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur()
                  saveLangSetting(id)
                }}
                className={`rounded-lg px-3 py-1 ${lang.setting === id ? 'bg-[var(--accent)] text-slate-900' : 'bg-slate-700 hover:bg-slate-600'}`}
              >
                {langLabel(id)}
              </button>
            ))}
          </div>
          <p className="text-xs text-slate-400">
            {tr(
              `Langue utilisée : ${lang.lang === 'fr' ? 'français' : 'anglais'}. Les dialogues et les noms viennent toujours de la ROM, dans sa langue.`,
              `Language in use: ${lang.lang === 'fr' ? 'French' : 'English'}. Dialogue and names always come from the ROM, in its language.`
            )}
          </p>
        </div>

    </div>
  )
}