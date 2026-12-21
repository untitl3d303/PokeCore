import { useEffect, useState } from 'react'
import type { RomList } from '@shared/api'
import { REGIONS, type Region } from '@shared/game'
import { tr } from '@shared/lang/tr'
import Modal from '../ui/Modal'
import LauncherRoms from '../LauncherRoms'
import LauncherFriends from '../LauncherFriends'
import CharacterPanel from '../CharacterPanel'
import { FriendsButton } from '../NetBadge'

// Outils du salon coop : ROM, Mon personnage et Amis sans quitter le salon, et choix de la région (hôte).
type Panel = 'rom' | 'char' | 'friends'
const romsChanged = new EventTarget()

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
  const cur = REGIONS.find((r) => r.id === value) ?? REGIONS[0]
  if (!canEdit) {
    return (
      <p className="text-sm text-slate-300">
        {tr('Région : ', 'Region: ')}<strong>{cur.name}</strong>{tr(' (la même pour tous les joueurs)', ' (the same for all players)')}
      </p>
    )
  }
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-sm text-slate-300">{tr('Région (la même pour tous) :', 'Region (the same for everyone):')}</span>
      {REGIONS.map((r) => {
        const on = r.id === value
        const ok = !!roms[r.id]
        return (
          <button
            key={r.id}
            type="button"
            tabIndex={-1}
            disabled={!ok}
            title={ok ? r.game : tr('ROM manquante (bouton ROM en haut)', 'ROM missing (ROM button at the top)')}
            onClick={(e) => { e.currentTarget.blur(); if (!on) onPick(r.id) }}
            className={`rounded-xl px-4 py-1.5 text-sm font-bold ${on ? 'bg-[var(--accent)] text-slate-950' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'} disabled:cursor-not-allowed disabled:opacity-40`}
          >
            {r.name}
          </button>
        )
      })}
    </div>
  )
}
