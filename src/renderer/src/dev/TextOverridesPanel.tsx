import { useEffect, useState } from 'react'
import { loadOverrides, OVERRIDES_KEY, saveOverrides, setOverride, type TextOverrides } from './textOverrides'
import { tr } from '@shared/lang/tr'

// Section du Menu développeur : liste des textes changés avec F8, modifiables ici aussi.

const box = 'rounded-lg border-2 border-slate-700 bg-slate-800 px-2 py-1 text-sm outline-none focus:border-amber-400'
const btn = 'rounded-lg border-2 border-slate-700 bg-slate-800 px-3 py-1 text-sm font-semibold hover:border-slate-500'

export default function TextOverridesPanel() {
  const [map, setMap] = useState<TextOverrides>(loadOverrides)
  const [msg, setMsg] = useState('')
  useEffect(() => {
    const on = (e: StorageEvent): void => { if (e.key === OVERRIDES_KEY) setMap(loadOverrides()) }
    window.addEventListener('storage', on)
    return () => window.removeEventListener('storage', on)
  }, [])
  const put = (next: TextOverrides): void => { saveOverrides(next); setMap(next) }
  const entries = Object.entries(map)

  return (
    <section className="rounded-xl bg-slate-900 p-3">
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <h2 className="font-semibold text-slate-300">{tr(`Textes des menus (${entries.length})`, `Menu texts (${entries.length})`)}</h2>
        <span className="text-xs text-slate-400">{tr('F8 dans la fenêtre du jeu, puis clic sur un texte', 'F8 in the game window, then click a text')}</span>
        <button type="button" className={`${btn} ml-auto`} onClick={() => {
          void navigator.clipboard.writeText(JSON.stringify(map, null, 2)).then(() => setMsg(tr('Copié.', 'Copied.')), () => setMsg(tr('Copie impossible.', 'Copy failed.')))
        }}>{tr('Copier (JSON)', 'Copy (JSON)')}</button>
        {entries.length > 0 && <button type="button" className={btn} onClick={() => put({})}>{tr('Tout remettre', 'Reset all')}</button>}
        <span className="text-xs text-amber-300">{msg}</span>
      </div>
      <div className="flex flex-col gap-1">
        {entries.map(([orig, value]) => (
          <div key={orig} className="flex items-center gap-2 text-sm">
            <span className="w-1/3 truncate text-slate-400" title={orig}>{orig}</span>
            <span className="text-slate-500">→</span>
            <input defaultValue={value} key={value} className={`${box} flex-1`} onBlur={(e) => put(setOverride(map, orig, e.target.value))} />
            <button type="button" className={btn} title={tr("Remettre le texte d'origine", 'Restore the original text')} onClick={() => put(setOverride(map, orig, orig))}>✕</button>
          </div>
        ))}
      </div>
    </section>
  )
}
