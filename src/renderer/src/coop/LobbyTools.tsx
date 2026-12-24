import { useEffect, useState } from 'react'
import type { RomList } from '@shared/api'
import { REGIONS, type Region } from '@shared/game'
import SoonRegions from '../ui/SoonRegion'
import { canPlayRegion, romNeeded } from '@shared/romKinds'
import { tr } from '@shared/lang/tr'
import Modal from '../ui/Modal'
import LauncherRoms from '../LauncherRoms'
import LauncherFriends from '../LauncherFriends'
import CharacterPanel from '../CharacterPanel'
import { FriendsButton } from '../NetBadge'

// Outils du salon coop : ROM, Mon personnage et Amis sans quitter le salon, et choix de la région (hôte).
type Panel = 'rom' | 'char' | 'friends'
export const romsChanged = new EventTarget()

export function LobbyMenu({ onInvite }: { onInvite?: (friend: string) => Promise<string> }) {
  const [panel, setPanel] = useState<Panel | null>(null)
  const title = (p: Panel): string => ({ rom: tr('Mes ROM', 'My ROMs'), char: tr('Mon personnage', 'My character'), friends: tr('Amis', 'Friends') })[p]
  return (
    <>
      {/* cases de la bande du haut : Skin à gauche (choix du joueur) */}
      {(['char', 'rom'] as const).map((id) => (
        <button key={id} type="button" tabIndex={-1} title={id === 'char' ? title(id) : undefined} onClick={() => setPanel(id)} className="hud-cell">
          {id === 'rom' ? 'ROM' : 'Skin'}
        </button>
      ))}
      <FriendsButton className="hud-cell" onClick={() => setPanel('friends')} />
      {panel && (
        <Modal title={title(panel)} wide={panel === 'char'} onClose={() => setPanel(null)}>
          {panel === 'rom' && <LauncherRoms onChange={() => romsChanged.dispatchEvent(new Event('change'))} />}
          {panel === 'char' && <CharacterPanel bare />}
          {panel === 'friends' && <LauncherFriends onInvite={onInvite} />}
        </Modal>
      )}
    </>
  )
}

// Région de la partie, la même pour tous. L'hôte la change tant que la partie n'a jamais été lancée
// (seulement vers une région dont il a la ROM) ; les autres la voient.
export function RegionPicker({ value, canEdit, onPick }: { value: Region; canEdit: boolean; onPick: (r: Region) => void }) {
  const [roms, setRoms] = useState<RomList>({})
  useEffect(() => {
    const load = (): void => void window.api.listRoms().then(setRoms).catch(() => setRoms({}))
    load()
    romsChanged.addEventListener('change', load)
    return () => romsChanged.removeEventListener('change', load)
  }, [])
  if (REGIONS.length < 2) return null
  // Même présentation que l'étape Réglages du Solo (Launcher, Choice) ; l'invité voit les cases sans pouvoir cliquer
  return (
    <div className="flex flex-col gap-2">
      <div className="text-sm text-slate-400">
        {canEdit ? tr('Région de la partie (la même pour tous) :', 'Region of the game (the same for everyone):') : tr('Région de la partie, choisie par l’hôte :', 'Region of the game, chosen by the host:')}
      </div>
      <div className="grid grid-cols-2 gap-2">
        {REGIONS.map((r) => {
          const on = r.id === value
          const ok = canPlayRegion(roms, r.id)
          return (
            <button
              key={r.id}
              type="button"
              tabIndex={-1}
              aria-pressed={on}
              disabled={!canEdit || !ok}
              title={ok ? r.game : tr('ROM manquante (bouton ROM en haut)', 'ROM missing (ROM button at the top)')}
              onClick={(e) => { e.currentTarget.blur(); if (!on) onPick(r.id) }}
              className={`hud-choice flex w-full flex-col gap-0.5 rounded-xl border-2 px-4 py-3 text-left disabled:cursor-default ${
                on ? 'border-[var(--accent)] bg-slate-800 shadow-lg' : `border-transparent bg-slate-800/50 text-slate-300 ${canEdit && ok ? 'hover:bg-slate-800' : 'opacity-50'}`
              }`}
            >
              <div className="flex items-center gap-2 text-lg font-bold">
                {r.name}
                {ok ? (
                  <span className="rounded bg-emerald-500/20 px-2 py-0.5 text-xs text-emerald-300">{tr('ROM prête', 'ROM ready')}</span>
                ) : (
                  <span className="rounded bg-rose-500/20 px-2 py-0.5 text-xs text-rose-300">{tr('ROM manquante', 'ROM missing')}</span>
                )}
                {r.id !== 'kanto' && <span className="rounded bg-amber-500/20 px-2 py-0.5 text-xs text-amber-300">{tr('bêta', 'beta')}</span>}
              </div>
              <div className="text-sm text-slate-400">{r.game}</div>
              {!ok && <div className="text-xs text-amber-300">{romNeeded(r.id)}</div>}
            </button>
          )
        })}
        <SoonRegions />
      </div>
    </div>
  )
}
