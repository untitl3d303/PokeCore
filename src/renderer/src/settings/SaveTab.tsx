import { useEffect, useState } from 'react'
import type { SaveStatus } from '@shared/mon'
import { currentLocation, isUpToDate } from '../game/saveLocation'
import { tr } from '@shared/lang/tr'
import { word } from '@shared/lang/words'

const btn =
  'rounded-lg px-3 py-2 text-sm font-semibold disabled:opacity-50'

function when(iso: string | null): string {
  if (!iso) return tr('jamais', 'never')
  try {
    return new Date(iso).toLocaleString(tr('fr-FR', 'en-US'))
  } catch {
    return iso
  }
}

// Sauvegarde MANUELLE : la partie en cours vit en mémoire, le disque n'est écrit que sur demande.
export default function SaveTab() {
  const [st, setSt] = useState<SaveStatus | null>(null)
  const [msg, setMsg] = useState<string | null>(null)
  const [confirm, setConfirm] = useState<'reload' | null>(null)
  const inGame = currentLocation() !== null

  useEffect(() => {
    void window.api.getSaveStatus().then(setSt)
  }, [])

  const save = async (): Promise<void> => {
    setSt(await window.api.saveGame(currentLocation()))
    setMsg(tr('Partie sauvegardée.', 'Game saved.'))
    setConfirm(null)
  }

  const restart = async (kind: 'reload'): Promise<void> => {
    if (confirm !== kind) {
      setConfirm(kind)
      setMsg(null)
      return
    }
    await window.api.reloadSave()
    window.location.reload() // retour au menu avec la partie rechargée
  }

  return (
    <div className="space-y-4 text-sm">
      <section className="rounded-lg bg-slate-800 p-3">
        <h3 className="mb-2 font-semibold">{tr('Partie en cours', 'Current game')}</h3>
        {st ? (
          <ul className="space-y-1 text-slate-200">
            <li>
              {tr('Dernière sauvegarde :', 'Last save:')} <b>{when(st.savedAt)}</b>
              {!st.exists && tr(' (aucun fichier sur le disque)', ' (no file on disk)')}
            </li>
            <li>
              {tr('Changements non sauvegardés :', 'Unsaved changes:')}{' '}
              <b className={isUpToDate(st) ? 'text-emerald-300' : 'text-amber-300'}>{isUpToDate(st) ? tr('non', 'no') : tr('oui', 'yes')}</b>
            </li>
            <li>
              {tr('Équipe :', 'Team:')} <b>{st.party}</b> {word('Mon')} · {word('Dex')}: <b>{st.dexCaught}</b> {tr('capturés', 'caught')}
            </li>
            <li>{st.location ? tr('Position sauvegardée : oui', 'Position saved: yes') : tr('Position sauvegardée : non (départ à Bourg Palette)', 'Position saved: no (start in Pallet Town)')}</li>
          </ul>
        ) : (
          <p className="text-slate-400">{tr('Lecture…', 'Loading…')}</p>
        )}
      </section>

      <section className="space-y-2">
        <p className="text-xs text-slate-400">
          {tr(
            'Le bouton 💾 du jeu fait la même chose. Rien n’est écrit sur le disque tout seul : sauvegarde quand tu veux. Si tu quittes sans sauvegarder, la progression depuis la dernière sauvegarde est perdue.',
            'The 💾 button in the game does the same thing. Nothing is written to disk by itself: save whenever you want. If you quit without saving, progress since the last save is lost.'
          )}
        </p>
        <button
          type="button"
          tabIndex={-1}
          className={`${btn} bg-[var(--accent)] text-slate-900 hover:brightness-110`}
          onClick={(e) => {
            e.currentTarget.blur()
            void save()
          }}
        >
          {tr('💾 Sauvegarder maintenant', '💾 Save now')}
        </button>
        {!inGame && <p className="text-xs text-slate-400">{tr('Hors du jeu, la position n’est pas mise à jour (seulement l’équipe, le sac et l’histoire).', 'Outside the game, the position is not updated (only the team, the Bag and the story).')}</p>}
        {msg && <p className="text-emerald-300">{msg}</p>}
      </section>

      <section className="space-y-2 border-t border-slate-700 pt-3">
        <button
          type="button"
          tabIndex={-1}
          disabled={!st?.exists}
          className={`${btn} bg-slate-700 text-slate-100 hover:bg-slate-600`}
          onClick={(e) => {
            e.currentTarget.blur()
            void restart('reload')
          }}
        >
          {confirm === 'reload' ? tr('Confirmer : perdre les changements non sauvegardés', 'Confirm: lose unsaved changes') : tr('↩ Recharger la dernière sauvegarde', '↩ Reload the last save')}
        </button>
        <p className="text-xs text-slate-400">{tr('Pour une nouvelle partie ou une autre sauvegarde : retour au menu (← Menu), puis choisis ta partie dans la liste.', 'For a new game or another save: go back to the menu (← Menu), then pick your game in the list.')}</p>
      </section>

      <section className="space-y-2 border-t border-slate-700 pt-3">
        <h3 className="font-semibold">{tr('Un bug ?', 'A bug?')}</h3>
        <p className="text-xs text-slate-400">
          {tr(
            'Le journal (pokecore.log) note ce qui s’est passé. Joins-le à ton signalement : ton nom Windows et ton dossier perso y sont déjà masqués.',
            'The log (pokecore.log) records what happened. Attach it to your report: your Windows name and personal folder are already hidden in it.'
          )}
        </p>
        <div className="flex flex-wrap gap-2">
          <button type="button" tabIndex={-1} className={`${btn} bg-slate-700 text-slate-100 hover:bg-slate-600`} onClick={() => void window.api.openLogs()}>
            {tr('📄 Ouvrir le dossier du journal', '📄 Open the log folder')}
          </button>
          <a
            href="https://github.com/untitl3d303/PokeCore/issues/new/choose"
            target="_blank"
            rel="noreferrer"
            className={`${btn} bg-slate-700 text-slate-100 hover:bg-slate-600`}
          >
            {tr('🐞 Signaler un bug', '🐞 Report a bug')}
          </a>
        </div>
      </section>
    </div>
  )
}
