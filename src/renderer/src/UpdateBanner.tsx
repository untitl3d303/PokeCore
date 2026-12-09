import { useEffect, useState } from 'react'
import type { UpdateState } from '@shared/update'
import { tr } from '@shared/lang/tr'
import { loadPrivacy } from './settings/privacyStore'

// Bandeau du launcher : « Nouvelle version disponible ». Vérifie une fois par lancement (jamais en pleine partie).
let checked: Promise<UpdateState> | null = null

export default function UpdateBanner() {
  const [st, setSt] = useState<UpdateState>({ kind: 'none' })
  const [hidden, setHidden] = useState(false)

  useEffect(() => {
    let alive = true
    if (!loadPrivacy().updates) return // coupé par le joueur (Réglages > Réseau)
    checked ??= window.api.checkUpdate()
    void checked.then((s) => alive && setSt(s))
    const off = window.api.onUpdateProgress((p) => setSt((s) => (s.kind === 'downloading' ? { ...s, percent: p } : s)))
    return () => {
      alive = false
      off()
    }
  }, [])

  if (hidden || st.kind === 'none') return null

  const install = async (): Promise<void> => {
    if (st.kind !== 'available') return
    setSt({ kind: 'downloading', info: st.info, percent: 0 })
    const err = await window.api.installUpdate()
    if (err) setSt({ kind: 'error', message: err })
  }

  const btn = 'rounded-lg px-3 py-1 text-sm font-semibold'
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-xl border border-[var(--accent)]/50 bg-slate-800 px-4 py-2 text-sm">
      {st.kind === 'available' && (
        <>
          <span>
            {tr('⬆ Nouvelle version ', '⬆ New version ')}
            <b>{st.info.version}</b>
            {tr(' disponible. Tes sauvegardes sont gardées.', ' available. Your saves are kept.')}
          </span>
          <a href={st.info.page} target="_blank" rel="noreferrer" className="text-xs text-slate-400 underline">
            {tr('Nouveautés', "What's new")}
          </a>
          <div className="ml-auto flex gap-2">
            <button type="button" tabIndex={-1} className={`${btn} bg-slate-700 hover:bg-slate-600`} onClick={() => setHidden(true)}>
              {tr('Plus tard', 'Later')}
            </button>
            <button type="button" tabIndex={-1} className={`${btn} bg-[var(--accent)] text-slate-950`} onClick={() => void install()}>
              {tr('Mettre à jour', 'Update')}
            </button>
          </div>
        </>
      )}
      {st.kind === 'downloading' && (
        <span>
          {tr(
            `Téléchargement de la version ${st.info.version}… ${st.percent} % — le jeu va se fermer puis se relancer tout seul.`,
            `Downloading version ${st.info.version}… ${st.percent}% — the game will close and restart by itself.`
          )}
        </span>
      )}
      {st.kind === 'error' && (
        <>
          <span className="text-red-300">{st.message}</span>
          <button type="button" tabIndex={-1} className={`${btn} ml-auto bg-slate-700 hover:bg-slate-600`} onClick={() => setHidden(true)}>
            {tr('Fermer', 'Close')}
          </button>
        </>
      )}
    </div>
  )
}
