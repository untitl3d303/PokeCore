import { useState } from 'react'
import type { SlotSummary } from '@shared/mon'
import { isHost, type MultiSave } from '@shared/coop/multiSave'
import { dismissInvite, useNet } from './net/session'
import Popup from './Popup'
import { tr, trLang } from '@shared/lang/tr'
import { REGIONS, type Region } from '@shared/game'
import { word } from '@shared/lang/words'
import { MonSprite, playTime } from './SlotPicker'

interface Props {
  saves: MultiSave[]
  slots: SlotSummary[]
  onOpen: (m: MultiSave) => void
  regions: Region[] // régions dont la ROM est prête : le salon s'ouvre sur la première, l'hôte la change dans le salon
  onCreate: (region: Region) => void
  onJoin: (host: string) => void
  onDelete: (id: string) => void // retire la sauvegarde multi ET sa partie
  onToSolo: (id: string) => void // garde la partie, qui redevient une sauvegarde solo
}

function when(iso: string | null): string {
  if (!iso) return tr('jamais lancée', 'never played')
  try {
    return new Date(iso).toLocaleString(trLang() === 'en' ? 'en-GB' : 'fr-FR')
  } catch {
    return iso
  }
}

const offlineAlert = (): { title: string; text: string } => ({
  title: tr('Hors ligne', 'Offline'),
  text: tr('Pas de connexion pour l’instant (reconnexion automatique). Réessaie dans quelques secondes.', 'No connection right now (reconnecting automatically). Try again in a few seconds.')
})

// Onglet Multi : les sauvegardes déjà jouées à plusieurs. Cliquer ouvre le salon d'attente.
export default function LauncherMulti({ saves, slots, regions, onOpen, onCreate, onJoin, onDelete, onToSolo }: Props) {
  const net = useNet()
  const [alert, setAlert] = useState<{ title: string; text: string } | null>(null)
  const [del, setDel] = useState<MultiSave | null>(null)
  const [solo, setSolo] = useState<MultiSave | null>(null)
  const online = net.status === 'online'
  // Salon créé mais jamais lancé : pas une vraie sauvegarde, on ne l'affiche pas.
  const sorted = saves.filter((m) => m.started).sort((a, b) => (b.lastPlayedAt ?? b.createdAt).localeCompare(a.lastPlayedAt ?? a.createdAt))

  const open = (m: MultiSave): void => {
    if (m.kicked)
      setAlert({
        title: tr('Sauvegarde fermée', 'Save closed'),
        text: tr(`${m.hostName} t’a exclu de cette sauvegarde : tu ne peux plus la rejoindre.`, `${m.hostName} kicked you from this save: you can no longer join it.`)
      })
    else if (!online) setAlert(offlineAlert())
    else onOpen(m)
  }

  return (
    <div className="flex flex-col gap-3">
      <button
        type="button"
        tabIndex={-1}
        onClick={() => (!online ? setAlert(offlineAlert()) : onCreate(regions[0] ?? 'kanto'))}
        className="mp-create flex flex-wrap items-baseline gap-x-4 rounded-2xl border-2 border-[var(--accent)] bg-slate-800 px-4 py-3 text-left hover:bg-slate-700"
      >
        <span className="mp-title text-lg font-bold text-[var(--accent)]">{tr('+ Créer un salon coop', '+ Create a co-op lobby')}</span>
        <span className="mp-sub text-sm text-slate-400">{tr('Nouvelle partie à plusieurs : tu es l’hôte, puis tu invites tes amis en un clic.', 'New multiplayer game: you are the host, then invite your friends in one click.')}</span>
      </button>

      {net.invites.map((h) => (
        <div key={h} className="flex items-center justify-between rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3">
          <span className="text-sm">
            <strong>{h}</strong> {tr('t’invite à son salon', 'invites you to their lobby')}
          </span>
          <span className="flex gap-2">
            <button type="button" tabIndex={-1} onClick={() => { dismissInvite(h); onJoin(h) }} className="rounded-xl bg-[var(--accent)] px-4 py-1 text-sm font-semibold text-slate-950">
              {tr('Rejoindre', 'Join')}
            </button>
            <button type="button" tabIndex={-1} onClick={() => dismissInvite(h)} className="rounded-xl bg-slate-800 px-3 py-1 text-sm hover:bg-slate-700">
              {tr('Ignorer', 'Ignore')}
            </button>
          </span>
        </div>
      ))}

      <div className="mp-sec text-sm font-semibold text-slate-300">{tr(`Mes sauvegardes multi (${sorted.length})`, `My multiplayer saves (${sorted.length})`)}</div>
      {sorted.length === 0 && <p className="text-sm text-slate-500">{tr('Aucune partie multi pour l’instant. Crée un salon ou rejoins une invitation.', 'No multiplayer game yet. Create a lobby or join an invitation.')}</p>}
      {sorted.map((m) => {
        const slot = slots.find((s) => s.id === m.slotId)
        const hostMe = isHost(m, net.username)
        return (
          <div key={m.id} className="mp-row flex items-stretch gap-2">
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => { e.currentTarget.blur(); open(m) }}
              className={`mp-card flex min-w-0 flex-1 flex-col gap-1 rounded-xl border-2 border-transparent px-4 py-3 text-left hover:bg-slate-800 ${m.kicked ? 'mp-kicked bg-rose-950/40 opacity-70' : 'bg-slate-800/60'}`}
            >
              <div className="flex flex-wrap items-baseline gap-x-3">
                <span className="mp-name text-base font-bold">{m.players.length > 0 ? m.players.join(' · ') : m.hostName}</span>
                {hostMe && <span className="mp-tag rounded bg-amber-400/20 px-2 py-0.5 text-xs text-amber-300">{tr('Hôte', 'Host')}</span>}
                {m.kicked && <span className="mp-tag rounded bg-rose-500/20 px-2 py-0.5 text-xs text-rose-300">{tr('Exclu', 'Kicked')}</span>}
              </div>
              <div className="flex flex-wrap items-baseline gap-x-3">
                {slot ? (
                  <>
                    <span className="text-sm font-semibold text-slate-200">{slot.trainerName}</span>
                    <span className="text-sm text-[var(--accent)]">⏱ {playTime(slot.playSeconds)}</span>
                    <span className="text-xs text-slate-400">🏅 {slot.badges}/8 · {word('Dex')} {slot.dexCaught}</span>
                  </>
                ) : (
                  <span className="text-xs text-slate-400">{tr('nouvelle histoire', 'new story')}</span>
                )}
                {REGIONS.length > 1 && <span className="text-xs text-slate-400">{REGIONS.find((r) => r.id === (m.region ?? 'kanto'))?.name}</span>}
                <span className="text-xs text-slate-400">{tr('Hôte ', 'Host ')}{m.hostName}</span>
              </div>
              <div className="text-xs text-slate-500">
                {tr('Dernière partie : ', 'Last played: ')}{when(m.lastPlayedAt)}
                {m.started && !m.kicked && ` · ${tr('tous les joueurs requis', 'all players needed')}`}
              </div>
              {slot && slot.party.length > 0 && (
                <div className="mt-1 flex flex-wrap gap-1">
                  {slot.party.map((p, i) => (
                    <div key={i} className="flex flex-col items-center">
                      <MonSprite dex={p.dex} form={p.form} shiny={p.shiny} name={p.name} />
                      <span className="text-[10px] text-slate-400">{tr('N.', 'Lv.')}{p.level}</span>
                    </div>
                  ))}
                </div>
              )}
              {m.banned.length > 0 && <div className="text-xs text-rose-300">{tr('Exclus : ', 'Kicked: ')}{m.banned.join(', ')}</div>}
            </button>
            <button type="button" tabIndex={-1} title={tr('Passer cette partie en solo', 'Switch this game to solo')} onClick={() => setSolo(m)} className="mp-act mp-solo rounded-xl bg-slate-800 px-3 text-xs font-semibold hover:bg-slate-700">
              Solo
            </button>
            <button type="button" tabIndex={-1} title={tr('Supprimer cette sauvegarde multi', 'Delete this multiplayer save')} onClick={() => setDel(m)} className="mp-act mp-del rounded-xl bg-slate-800 px-3 text-sm hover:bg-rose-900">
              ✕
            </button>
          </div>
        )
      })}

      {solo && (
        <Popup
          title={tr('Passer cette partie en solo ?', 'Switch this game to solo?')}
          text={tr(
            'Elle quitte le multi et apparaît dans l’onglet Solo, avec toute ta progression. Tu ne pourras plus la relancer avec ce groupe : il faudrait que l’hôte te réinvite dans une nouvelle partie.',
            'It leaves multiplayer and appears in the Solo tab, with all your progress. You will not be able to resume it with this group: the host would have to invite you again into a new game.'
          )}
          confirmLabel={tr('Passer en solo', 'Switch to solo')}
          cancelLabel={tr('Annuler', 'Cancel')}
          onConfirm={() => { onToSolo(solo.id); setSolo(null) }}
          onCancel={() => setSolo(null)}
        />
      )}
      {alert && <Popup title={alert.title} text={alert.text} onConfirm={() => setAlert(null)} />}
      {del && (
        <Popup
          title={tr('Supprimer cette sauvegarde multi ?', 'Delete this multiplayer save?')}
          text={tr(
            'Ta partie de ce groupe est effacée de ce PC (équipe, sac, progression). Les autres joueurs gardent la leur. Impossible d’annuler. Pour garder ta partie, utilise plutôt « Solo ».',
            'Your game with this group is erased from this PC (team, bag, progress). The other players keep theirs. This cannot be undone. To keep your game, use “Solo” instead.'
          )}
          confirmLabel={tr('Supprimer', 'Delete')}
          cancelLabel={tr('Annuler', 'Cancel')}
          danger
          onConfirm={() => { onDelete(del.id); setDel(null) }}
          onCancel={() => setDel(null)}
        />
      )}
    </div>
  )
}
