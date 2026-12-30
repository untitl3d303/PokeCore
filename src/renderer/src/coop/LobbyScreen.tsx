import { useEffect, useRef, useState } from 'react'
import { TEAM_COLORS, TEAM_NAMES } from '@shared/coop/teams'
import { canPlay, dismissInvite, getFriends, getMate, getTransport, STATUS_TEXT, useNet } from '../net/session'
import { LobbyClient, LobbyHost } from '../net/lobbyService'
import { watchRoom } from '../net/gameRoomService'
import { shinyLabel } from '@shared/rules'
import RulesPanel from '../settings/RulesPanel'
import DsWarning, { readGenCap, useGenCap } from '../settings/DsWarning'
import { clampRandom, genBlock, lobbyGenCap, ownedGens } from '@shared/randomizer/gens'
import { canPlayRegion, romNeeded } from '@shared/romKinds'
import { MODES, type Region } from '@shared/game'
import { canLaunch, canLaunchWithout, createLobby, missingPlayers, reduce, type LobbyError, type LobbyMessage, type LobbyState } from '@shared/coop/lobby'
import { normalizeUsername } from '@shared/coop/netProtocol'
import { partner } from '@shared/coop/duo'
import { banPlayer, isHost, markStarted, requiredPlayers, setHost, type MultiSave } from '@shared/coop/multiSave'
import Popup from '../Popup'
import { GearIcon, NetCell } from '../NetBadge'
import HudOrb from '../ui/HudOrb'
import HudScroll from '../ui/HudScroll'
import SettingsMenu from '../settings/SettingsMenu'
import { useMapLabels } from '../useMapLabels'
import { useMenuNav } from '../ui/useMenuNav'
import { tr } from '@shared/lang/tr'
import HudFrame from '../ui/HudFrame'
import { getTwin } from '../twin/twinState'
import { LobbyMenu, RegionPicker, romsChanged } from './LobbyTools'

// Salon d'attente coop LOCAL (démonstration) : tout passe par des messages sérialisables (LobbyMessage)
// que reduce() applique. Plus tard, ces messages iront sur le réseau au lieu de send() local.
const DEMO_ME = 'me'
const FAKE = 'fake'

const errors = (): Record<LobbyError, string> => ({
  'name-taken': tr('Ce nom est déjà pris.', 'This name is already taken.'),
  'name-invalid': tr('Nom invalide.', 'Invalid name.'),
  full: tr('Le salon est plein.', 'The lobby is full.'),
  'not-host': tr('Seul l’hôte peut faire ça.', 'Only the host can do that.'),
  'not-ready': tr('Tout le monde doit être prêt.', 'Everyone must be ready.'),
  'too-few': tr('Il faut au moins 2 joueurs.', 'At least 2 players are needed.'),
  'unknown-player': tr('Joueur inconnu.', 'Unknown player.'),
  'already-joined': tr('Déjà dans le salon.', 'Already in the lobby.'),
  'already-started': tr('La partie est déjà lancée.', 'The game has already started.'),
  banned: tr('Tu as été exclu de cette sauvegarde.', 'You have been kicked from this save.'),
  'not-member': tr('Cette sauvegarde a déjà commencé sans toi.', 'This save already started without you.'),
  'missing-players': tr('Il manque des joueurs de la sauvegarde.', 'Some players of the save are missing.'),
  'cannot-kick': tr('L’hôte ne peut pas être exclu.', 'The host cannot be kicked.'),
  'team-full': tr('Il n’y a plus assez de place dans cette équipe (2 joueurs).', 'There is not enough room left in this team (2 players).'),
  'duo-full': tr('Il ne reste qu’une place : il en faut deux pour un duo.', 'Only one slot left: a duo needs two.'),
  'duo-not-member': tr('Cette sauvegarde a commencé sans ton partenaire : l’hôte peut vous inviter une fois la partie lancée.', 'This save started without your partner: the host can invite you once the game is running.')
})

const netErrors = (): Record<string, string> => ({
  'host-offline': tr('L’hôte est hors ligne.', 'The host is offline.'),
  'not-invited': tr('L’hôte ne t’a pas invité.', 'The host did not invite you.'),
  timeout: tr('L’hôte ne répond pas (salon fermé ou connexion coupée). Demande-lui de te réinviter.', 'The host is not responding (lobby closed or connection lost). Ask them to invite you again.'),
  closed: tr('L’hôte a quitté : le salon est fermé.', 'The host left: the lobby is closed.'),
  full: tr('Le salon est plein.', 'The lobby is full.'),
  'duo-full': errors()['duo-full'],
  'duo-not-member': errors()['duo-not-member'],
  banned: tr('L’hôte t’a exclu de cette sauvegarde : tu ne peux plus la rejoindre.', 'The host kicked you from this save: you can no longer join it.'),
  'not-member': tr('Cette sauvegarde a déjà commencé sans toi : tu n’en fais pas partie.', 'This save already started without you: you are not part of it.'),
  kicked: tr('L’hôte t’a exclu de cette sauvegarde : tu ne pourras plus la rejoindre.', 'The host kicked you from this save: you will no longer be able to join it.')
})

// Boutons du pied collés aux coins (assets/hud.css .hud-ear-*, step 574)
const EAR_L = 'hud-ear-l font-semibold disabled:opacity-30'
const EAR_R = 'hud-ear-r font-semibold'
const CARD = 'rounded-2xl border border-slate-800 bg-gradient-to-b from-slate-800 to-slate-900 p-4'

// Même cadre que le lanceur : en-tête, onglets (Multi actif), zone défilante, boutons en bas.
// Clavier : flèches = bouton voisin, Entrée / Espace = cliquer, Échap / X / Retour arrière = onBack.
// onTab : 2J scindé, salon commun — les deux moitiés passent du salon à l'Arène et retour.
export function Shell({ title, footer, children, onBack, onInvite, tab = 'multi', onTab }: { title: string; footer?: React.ReactNode; children: React.ReactNode; onBack?: () => void; onInvite?: (friend: string) => Promise<string>; tab?: 'multi' | 'arena'; onTab?: () => void }) {
  const ref = useRef<HTMLDivElement>(null)
  const [settingsOpen, setSettingsOpen] = useState(false)
  useMenuNav(ref, { onBack, enabled: !settingsOpen })
  return (
    <div ref={ref} className="hud-bg relative h-full w-full overflow-hidden bg-slate-950">
      <HudFrame />
      <div className="hud-inner relative flex h-full w-full flex-col gap-3 overflow-y-auto overflow-x-hidden bg-slate-900 p-5 text-slate-100">
        <div className="hud-band">
          {/* Logo animé comme le lanceur (step 574) ; la case vide garde la place du titre */}
          <h1 className="hud-title flex items-center gap-2 text-xl font-semibold tracking-wide text-[var(--accent)]">
            <HudOrb />
            <span className="hud-logo-wrap">
              <span className="hud-logo block h-9 w-9 shrink-0 rounded-full" />
            </span>
            <span className="hud-title-text">{title}</span>
          </h1>
          <div className="hud-cells">
            <LobbyMenu onInvite={onInvite} />
            <NetCell />
            <button type="button" tabIndex={-1} title={tr('Paramètres', 'Settings')} onClick={() => setSettingsOpen(true)} className="hud-cell">
              <GearIcon />
            </button>
          </div>
        </div>
        <div className="hud-tabs hud-tabrow flex gap-2 pb-1">
          {onTab
            ? [['multi', 'Multi'], ['arena', tr('Arène', 'Arena')]].map(([id, n]) => (
                <button key={id} type="button" tabIndex={-1} aria-pressed={id === tab} onClick={() => id !== tab && onTab()} className={`hud-seg hud-tab rounded-xl px-5 py-1.5 text-sm font-bold ${id === tab ? 'bg-[var(--accent)] text-slate-950' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'}`}>
                  {n}
                </button>
              ))
            : [['solo', 'Solo'], ['multi', 'Multi']].map(([id, n]) => (
                <span key={id} aria-pressed={id === 'multi'} className={`hud-seg hud-tab rounded-xl px-5 py-1.5 text-sm font-bold ${id === 'multi' ? 'bg-[var(--accent)] text-slate-950' : 'bg-slate-800 text-slate-500 opacity-60'}`}>
                  {n}
                </span>
              ))}
        </div>
        <HudScroll className="min-h-0 flex-1" inner="flex flex-col gap-3 px-1 py-1">{children}</HudScroll>
        {footer && <div className="hud-foot gap-3">{footer}</div>}
      </div>
      {settingsOpen && (
        <div className="fixed inset-0 z-30">
          <SettingsMenu onClose={() => setSettingsOpen(false)} onInvite={onInvite} />
        </div>
      )}
    </div>
  )
}

interface Props {
  playerName: string
  multi?: MultiSave | null // sauvegarde multi ouverte depuis le lanceur
  join?: string | null // hôte à rejoindre tout de suite (invitation)
  autoInvite?: string[] // amis à inviter dès la création du salon
  onMulti?: (m: MultiSave) => void // la sauvegarde multi a changé (lancée, joueur exclu)
  onGuestGroup?: (state: LobbyState, host: string) => Promise<string | null> // invité : enregistre la sauvegarde multi
  onKicked?: (groupId: string) => void
  onRegion?: (groupId: string, region: Region) => Promise<string | null> // région changée (partie jamais lancée) : nouvelle histoire dans cette région, ou raison du refus
  onRunning?: (host: string, groupId: string) => void // la partie tourne déjà chez un autre joueur : on la rejoint
  confirmBack?: () => Promise<boolean> // demandé avant de quitter le salon (2J scindé : l'écran partagé se ferme avec)
  onArena?: () => void // 2J scindé : aller à l'Arène à deux
  onBack: () => void
  onLaunch: (lobby?: LobbyState, me?: string) => void
}

// Invitation au salon de cette sauvegarde : de son hôte ou d'un autre membre (qui l'a relancée sans l'hôte).
// L'hôte de la sauvegarde ne suit qu'une invitation qui nomme cette sauvegarde (sinon il ouvre son salon).
function lobbyInviter(m: MultiSave, invites: string[], inGame: Record<string, string>, saves: Record<string, string>, me: string): string | undefined {
  return invites.find((h) => !inGame[h] && (saves[h] ? saves[h] === m.id : !isHost(m, me) && (h === m.hostName || m.players.includes(h))))
}

export default function LobbyScreen({ playerName, multi, join, autoInvite, onMulti, onGuestGroup, onKicked, onRegion, onRunning, confirmBack, onArena, onBack: leave, onLaunch }: Props) {
  const placeName = useMapLabels()
  const net = useNet()
  const [lobby, setLobby] = useState<LobbyState | null>(null)
  const [log, setLog] = useState<LobbyMessage[]>([])
  const [role, setRole] = useState<'demo' | 'host' | 'client'>('demo')
  const [netError, setNetError] = useState('')
  const [invitedMsg, setInvitedMsg] = useState('')
  const [alert, setAlert] = useState<{ title: string; text: string; leave?: boolean } | null>(null)
  const [kickAsk, setKickAsk] = useState<string | null>(null)
  const [goWithout, setGoWithout] = useState(false) // confirmation : lancer sans les absents
  // Partie multi déjà commencée : son Random est figé (celui de la sauvegarde de l'hôte).
  const [saved, setSaved] = useState<{ introDone: boolean; random: LobbyState['settings']['random']; slotId: string } | null>(null)
  useEffect(() => {
    void window.api.getSaveStatus().then((st) => setSaved({ introDone: st.introDone, random: st.random, slotId: st.slotId }))
  }, [])
  // Sauvegarde multi déjà lancée : toutes ses règles sont figées (un vote en jeu peut les changer).
  const frozen = !!multi?.started
  // le Random de la sauvegarde active ne compte que si c'est bien celle de ce groupe
  const mySave = !!saved && (!multi || saved.slotId === multi.slotId)
  const randomLocked = frozen || (mySave && !!saved?.introDone)
  const multiRef = useRef(multi ?? null)
  multiRef.current = multi ?? null
  const registered = useRef(false)
  const host = useRef<LobbyHost | null>(null)
  const client = useRef<LobbyClient | null>(null)
  const ME = role === 'demo' ? DEMO_ME : net.username

  const send = (msg: LobbyMessage): void => {
    setLog((l) => [...l.slice(-19), msg])
    if (role === 'host') host.current?.send(msg)
    else if (role === 'client') client.current?.send(msg)
    else setLobby((s) => (s ? reduce(s, msg) : s))
  }

  // Hôte d'une partie déjà commencée : le salon affiche le Random figé de sa sauvegarde.
  const lockedRandom = mySave && saved?.introDone && (!frozen || !multi?.settings?.random) ? JSON.stringify(saved.random) : null
  const shownRandom = lobby ? JSON.stringify(lobby.settings.random) : null
  useEffect(() => {
    if (role === 'client' || lockedRandom === null || shownRandom === null || lockedRandom === shownRandom) return
    send({ type: 'settings', id: ME, settings: { random: saved?.random ?? null } })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [role, lockedRandom, shownRandom])

  // Générations : chacun annonce les siennes ; une nouvelle partie prend celles que tous possèdent (rognage au lancement).
  // Qui n'a pas la région ou les images ne peut pas être « Prêt ».
  const { cap, roms, refresh: refreshCap } = useGenCap()
  useEffect(() => {
    romsChanged.addEventListener('change', refreshCap)
    return () => romsChanged.removeEventListener('change', refreshCap)
  }, [refreshCap])
  const mine = lobby?.players.find((p) => p.id === ME)
  const hostKnowsGens = !!lobby?.players.find((p) => p.id === lobby.hostId)?.gens // ancienne version chez l'hôte : rien à lui envoyer
  useEffect(() => {
    if (cap === null || !mine || !hostKnowsGens || lobbyGenCap([mine]) === cap) return
    send({ type: 'gens', id: ME, gens: ownedGens(cap) })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [role, cap, mine?.id, mine?.gens?.join(), hostKnowsGens])
  const startedGame = !lobby || lobby.required.length > 0 || (role !== 'client' && randomLocked) || !hostKnowsGens
  const rnd = lobby?.settings.random
  const effective = rnd && !startedGame ? clampRandom(rnd, lobbyGenCap(lobby!.players)) : rnd
  const gensBlock = cap === null ? null : genBlock(effective, cap)
  const region = lobby?.region ?? 'kanto'
  const regionBlock =
    role === 'client' && roms && lobby && !canPlayRegion(roms, region)
      ? tr('L’hôte a choisi une région que tu n’as pas. ', 'The host chose a region you don’t have. ') + romNeeded(region)
      : ''
  useEffect(() => {
    if ((regionBlock || gensBlock) && mine?.ready) send({ type: 'ready', id: ME, ready: false })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [regionBlock, gensBlock, mine?.ready])
  // Solo x2 : une seule personne pour les deux parties, un seul « Prêt » suffit
  const followReady = getTwin()?.mode === 'solo' && getTwin()?.part === 1 && !regionBlock && !gensBlock && !!mine && !mine.ready && !!lobby?.players.find((p) => p.id === net.mate)?.ready
  useEffect(() => {
    if (followReady) send({ type: 'ready', id: ME, ready: true })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [followReady])

  // Salon en ligne : l'hôte est l'autorité, les invités reçoivent son état.
  function createOnline(): void {
    const t = getTransport()
    if (!t) return
    const m = multiRef.current
    const h = new LobbyHost(t, net.username, m?.settings ?? {}, m ? { groupId: m.id, required: requiredPlayers(m), banned: m.banned, region: m.region, duo: net.mate } : { duo: net.mate })
    host.current = h
    setRole('host')
    setLobby(h.current)
    h.subscribe(setLobby)
    // les autres joueurs de la sauvegarde sont invités tout de suite (ceux qui l'attendent entrent seuls)
    const others = (m?.players ?? []).filter((n) => n !== normalizeUsername(net.username))
    for (const f of new Set([...(autoInvite ?? []), ...others])) void h.invite(f)
  }
  async function joinOnline(hostName: string): Promise<void> {
    const t = getTransport()
    if (!t) return
    const c = new LobbyClient(t, net.username, hostName)
    client.current = c
    setRole('client')
    setNetError('')
    c.subscribe(() => {
      setLobby(c.state)
      if (c.state && !registered.current) {
        registered.current = true
        void onGuestGroup?.(c.state, hostName).then((why) => {
          if (why) setAlert({ title: tr('Impossible de rejoindre', 'Unable to join'), text: why, leave: true })
        })
      }
      if (c.error) {
        const text = netErrors()[c.error] ?? tr('Erreur : ', 'Error: ') + c.error
        setNetError(text)
        if (c.error === 'kicked' && (multiRef.current?.id || c.state?.groupId)) onKicked?.(multiRef.current?.id ?? c.state!.groupId)
        if (['kicked', 'banned', 'not-member'].includes(c.error)) setAlert({ title: c.error === 'kicked' ? tr('Tu as été exclu', 'You have been kicked') : tr('Accès refusé', 'Access denied'), text, leave: true })
      }
    })
    dismissInvite(hostName)
    c.gens = ownedGens(await readGenCap())
    const mate = getMate()?.mate ?? ''
    c.duo = mate === hostName ? '' : mate
    // l'autre moitié de l'écran ouvre son salon, ou entre chez l'hôte, en même temps : on redemande vite, plus longtemps
    await (mate === hostName ? c.join(400, 60) : mate ? c.join(800, 30) : c.join())
  }
  const onBack = (): void => {
    void Promise.resolve(confirmBack?.() ?? true).then((ok) => ok && leave())
  }
  async function quit(): Promise<void> {
    if (confirmBack && !(await confirmBack())) return
    host.current?.close()
    client.current?.leave()
    host.current = null
    client.current = null
    leave()
  }
  const launched = useRef(false)
  const started = useRef(false)
  // Ouverture depuis le lanceur : l'hôte crée son salon, un invité rejoint l'invitation (ou attend celle de l'hôte).
  useEffect(() => {
    if (started.current || !canPlay(net)) return
    const inviter = multi && lobbyInviter(multi, net.invites, net.inGame, net.saves, net.username)
    if (join) {
      started.current = true
      void joinOnline(join)
    } else if (inviter) {
      // l'hôte, ou un autre membre qui a relancé la sauvegarde, a déjà ouvert le salon
      started.current = true
      void joinOnline(inviter)
    } else if (multi && isHost(multi, net.username)) {
      started.current = true
      createOnline()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [net.status, net.mate, net.invites, join, multi])
  // Relancer sans l'hôte : j'ouvre le salon et je deviens l'hôte de la sauvegarde.
  function openMyself(): void {
    if (host.current) return
    client.current?.leave() // invitation périmée (salon fermé) : on la laisse tomber
    client.current = null
    started.current = true
    setNetError('')
    createOnline()
  }
  // Sauvegarde déjà lancée : tant que le salon est ouvert, on cherche ceux qui y jouent encore (réponse lente,
  // connexion arrivée après le clic) et on les rejoint au lieu de les attendre ici.
  const runGroup = multi?.started ? multi.id : lobby?.required.length ? lobby.groupId : ''
  const runNames = (multi?.started ? [...multi.players, multi.hostName] : (lobby?.required ?? [])).join()
  const onRunningRef = useRef(onRunning)
  onRunningRef.current = onRunning
  useEffect(() => {
    const t = canPlay(net) && runGroup ? getTransport() : null
    if (!t) return
    return watchRoom(t, runGroup, runNames.split(','), net.username, (h) => {
      if (!launched.current) onRunningRef.current?.(h, runGroup)
    })
  }, [net.status, net.mate, net.username, runGroup, runNames])
  // Fermeture différée : en mode dev, React démonte/remonte une fois l'écran (StrictMode) ;
  // fermer tout de suite tuait le salon et l'invité restait bloqué sur « Connexion au salon ».
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => {
    if (closeTimer.current) clearTimeout(closeTimer.current)
    closeTimer.current = null
    return () => {
      closeTimer.current = setTimeout(() => {
        if (launched.current) return // partie lancée : le salon n'est plus à fermer, les joueurs restent connectés
        host.current?.close()
        client.current?.leave()
      }, 0)
    }
  }, [])
  // Invité : l'hôte a changé la région -> ma sauvegarde de ce groupe repart dans la nouvelle région.
  const seenRegion = useRef<Region | null>(null)
  useEffect(() => {
    if (role !== 'client' || !lobby?.groupId || regionBlock) return
    const r = lobby.region ?? 'kanto'
    if (seenRegion.current === null || seenRegion.current === r) {
      seenRegion.current = r
      return
    }
    seenRegion.current = r
    void onRegion?.(lobby.groupId, r)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [role, lobby?.region, lobby?.groupId, regionBlock])
  function pickRegion(r: Region): void {
    send({ type: 'region', id: ME, region: r })
    if (lobby?.groupId) void onRegion?.(lobby.groupId, r).then((why) => why && setAlert({ title: tr('Région', 'Region'), text: why }))
  }
  // Tout le monde entre en jeu en même temps quand l'hôte lance (mode en ligne).
  useEffect(() => {
    if (role !== 'demo' && lobby?.phase === 'started' && !launched.current) {
      launched.current = true
      host.current?.detach()
      client.current?.detach()
      if (multi && role === 'host') onMulti?.(markStarted(setHost(multi, net.username), lobby.players.map((p) => p.name)))
      onLaunch(lobby, net.username)
    }
  }, [role, lobby, onLaunch, net.username])
  async function kick(name: string): Promise<void> {
    setKickAsk(null)
    await host.current?.kick(name)
    if (multi) onMulti?.(banPlayer(multi, name))
    setInvitedMsg(tr(`${name} a été exclu de la sauvegarde.`, `${name} has been kicked from the save.`))
  }
  // Le message sert aussi à la fenêtre Amis (en-tête du salon).
  async function invite(friend: string): Promise<string> {
    const ok = await (host.current ?? client.current)?.invite(friend)
    const text = ok ? tr(`Invitation envoyée à ${friend}.`, `Invitation sent to ${friend}.`) : tr(`${friend} est hors ligne.`, `${friend} is offline.`)
    setInvitedMsg(text)
    return text
  }

  const popup = (
    <>
      {alert && <Popup title={alert.title} text={alert.text} danger onConfirm={() => { setAlert(null); if (alert.leave) quit() }} />}
      {kickAsk && (
        <Popup
          title={tr(`Exclure ${kickAsk} ?`, `Kick ${kickAsk}?`)}
          text={tr('Il sera retiré de cette sauvegarde et ne pourra plus jamais la rejoindre. Tu ne pourras pas annuler.', 'They will be removed from this save and can never join it again. This cannot be undone.')}
          confirmLabel={tr('Exclure', 'Kick')}
          cancelLabel={tr('Annuler', 'Cancel')}
          danger
          onConfirm={() => void kick(kickAsk)}
          onCancel={() => setKickAsk(null)}
        />
      )}
    </>
  )

  if (!lobby && multi) {
    const hostMe = isHost(multi, net.username)
    return (
      <Shell title={tr('Salon d’attente', 'Waiting room')} onBack={onBack} footer={<button type="button" tabIndex={-1} onClick={onBack} className={EAR_L}>{tr('← Retour', '← Back')}</button>}>
        {!canPlay(net) ? (
          <p className="text-sm text-red-400">{net.status === 'name-taken' ? STATUS_TEXT['name-taken'] : tr('Hors ligne : reconnexion automatique, le salon s’ouvrira dès que la connexion revient.', 'Offline: reconnecting automatically, the lobby will open as soon as the connection is back.')}</p>
        ) : hostMe ? (
          <p className="text-sm text-slate-400">{tr('Création du salon…', 'Creating the lobby…')}</p>
        ) : (
          <p className="text-sm text-slate-300">
            {tr('En attente de l’invitation de ', 'Waiting for the invitation from ')}<strong>{multi.hostName}</strong>{tr('… Dès qu’il ouvre cette sauvegarde, tu rejoins le salon automatiquement.', '… As soon as they open this save, you join the lobby automatically.')}
          </p>
        )}
        {canPlay(net) && (!hostMe || netError) && (
          <div className="flex flex-col gap-1">
            <button type="button" tabIndex={-1} onClick={openMyself} className="self-start rounded-xl bg-[var(--accent)] px-4 py-2 text-sm font-bold text-slate-950 hover:brightness-110">
              {tr('Relancer sans l’hôte', 'Relaunch without the host')}
            </button>
            <p className="text-xs text-slate-500">{tr('Tu ouvres le salon et tu deviens l’hôte ; les autres joueurs de la sauvegarde sont invités.', 'You open the lobby and become the host; the other players of the save are invited.')}</p>
          </div>
        )}
        {netError && <p className="text-sm text-red-400">{netError}</p>}
        {multi.settings && (
          <>
            <div className="text-sm font-semibold text-slate-300">{tr('Réglages (hôte)', 'Settings (host)')}</div>
            <RulesPanel region={multi.region} value={multi.settings} onChange={() => undefined} coop readOnly modeLocked randomLocked={!!multi.settings.random} />
          </>
        )}
        {popup}
      </Shell>
    )
  }

  if (!lobby && join) {
    return (
      <Shell title={tr('Salon coop', 'Co-op lobby')} onBack={onBack} footer={<button type="button" tabIndex={-1} onClick={onBack} className={EAR_L}>{tr('← Retour', '← Back')}</button>}>
        <p className="text-sm text-slate-300">{tr(`Connexion au salon de ${join}…`, `Connecting to ${join}'s lobby…`)}</p>
        {netError && <p className="text-sm text-red-400">{netError}</p>}
        {popup}
      </Shell>
    )
  }

  if (!lobby) {
    return (
      <Shell
        title={tr('Salon coop', 'Co-op lobby')}
        onBack={onBack}
        footer={
          <>
            <button type="button" tabIndex={-1} onClick={onBack} className={EAR_L}>{tr('← Retour', '← Back')}</button>
            <button type="button" tabIndex={-1} onClick={() => { setRole('demo'); setLobby(createLobby(DEMO_ME, playerName || tr('Joueur', 'Player'))) }} className={EAR_R}>{tr('Démo locale', 'Local demo')}</button>
          </>
        }
      >
        {netError && <p className="text-sm text-red-400">{netError}</p>}
        {canPlay(net) ? (
          <>
            <p className="text-sm text-slate-400">{tr('Connecté en tant que ', 'Connected as ')}<strong>{net.username}</strong>{tr('. Crée une partie puis invite un ami, ou rejoins une invitation.', '. Create a game then invite a friend, or join an invitation.')}</p>
            <button type="button" tabIndex={-1} data-nav-default onClick={createOnline} className="rounded-2xl border-2 border-[var(--accent)] bg-slate-800 px-4 py-4 text-left shadow-lg hover:bg-slate-700">
              <div className="text-lg font-bold text-[var(--accent)]">{tr('＋ Créer une partie en ligne', '＋ Create an online game')}</div>
              <div className="text-sm text-slate-400">{tr('Tu es l’hôte, puis tu invites tes amis.', 'You are the host, then you invite your friends.')}</div>
            </button>
            {net.invites.map((h) => (
              <div key={h} className="flex items-center justify-between rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3">
                <span className="text-sm"><strong>{h}</strong> {tr('t’invite à son salon', 'invites you to their lobby')}</span>
                <button type="button" tabIndex={-1} onClick={() => void joinOnline(h)} className="rounded-xl bg-[var(--accent)] px-4 py-1 text-sm font-semibold text-slate-950">{tr('Rejoindre', 'Join')}</button>
              </div>
            ))}
          </>
        ) : (
          <p className="text-sm text-slate-400">{tr('Pas connecté au réseau (nom d’utilisateur dans le lanceur). Tu peux essayer la démonstration locale.', 'Not connected to the network (username in the launcher). You can try the local demo.')}</p>
        )}
      </Shell>
    )
  }

  const me = lobby.players.find((p) => p.id === ME)
  const fake = lobby.players.find((p) => p.id === FAKE)
  const set = (s: Partial<LobbyState['settings']>): void => send({ type: 'settings', id: ME, settings: s })
  const chip = (on: boolean): string =>
    `rounded-xl border-2 px-4 py-1.5 text-sm font-semibold ${on ? 'border-[var(--accent)] bg-slate-800 shadow-lg' : 'border-transparent bg-slate-800/50 text-slate-300 hover:bg-slate-800'}`

  if (lobby.phase === 'started' && role === 'demo') {
    return (
      <Shell
        title={tr('Partie lancée', 'Game started')}
        onBack={onBack}
        footer={
          <>
            <button type="button" tabIndex={-1} onClick={onBack} className={EAR_L}>{tr('Quitter', 'Quit')}</button>
            <button type="button" tabIndex={-1} data-nav-default onClick={() => onLaunch()} className={EAR_R} style={{ width: 'auto', padding: '0 32px 0 48px' }}>{tr('Entrer dans le jeu (solo pour l’instant)', 'Enter the game (solo for now)')}</button>
          </>
        }
      >
        <p className={`${CARD} text-sm text-slate-300`}>
          {tr(
            `Mode ${MODES.find((m) => m.id === lobby.settings.mode)?.name}, difficulté ${lobby.settings.difficulty}, Shiny ${shinyLabel(lobby.settings.shinyOdds)}${lobby.settings.shinyPerfectIvs ? ' (IV 31)' : ''}, Random ${lobby.settings.random ? 'oui' : 'non'}, niveau maximum ${lobby.settings.levelCap ? 'oui' : 'non'}. Départ : ${placeName(lobby.start.group, lobby.start.map)}.`,
            `Mode ${MODES.find((m) => m.id === lobby.settings.mode)?.name}, difficulty ${lobby.settings.difficulty}, Shiny ${shinyLabel(lobby.settings.shinyOdds)}${lobby.settings.shinyPerfectIvs ? ' (IV 31)' : ''}, Random ${lobby.settings.random ? 'yes' : 'no'}, level cap ${lobby.settings.levelCap ? 'yes' : 'no'}. Start: ${placeName(lobby.start.group, lobby.start.map)}.`
          )}
        </p>
      </Shell>
    )
  }

  const missing = missingPlayers(lobby)
  const arriving = (lobby.held ?? []).filter((n) => !missing.some((m) => normalizeUsername(m) === n)) // deuxième moitié d'un duo, en chemin
  const without = role !== 'client' && canLaunchWithout(lobby)
  const canGo = canLaunch(lobby) || without
  const friendsToInvite = (getFriends()?.friends() ?? []).filter((n) => !lobby.banned.includes(n) && !lobby.players.some((p) => p.id === n) && (lobby.required.length === 0 || lobby.required.includes(n)))
  return (
    <Shell
      title={tr('Salon coop', 'Co-op lobby')}
      onTab={onArena}
      onBack={quit}
      onInvite={role !== 'demo' ? invite : undefined}
      footer={
        <>
          <button type="button" tabIndex={-1} onClick={quit} className={EAR_L}>{tr('← Retour', '← Back')}</button>
          <div className="flex items-stretch">
            <button
              type="button"
              tabIndex={-1}
              data-nav-default={role === 'client' ? true : undefined}
              disabled={(!!regionBlock || !!gensBlock) && !me?.ready}
              onClick={(e) => { e.currentTarget.blur(); send({ type: 'ready', id: ME, ready: !me?.ready }) }}
              aria-pressed={!!me?.ready}
              title={me?.ready ? tr('Cliquer pour annuler', 'Click to cancel') : undefined}
              className={`hud-ready font-bold disabled:cursor-not-allowed disabled:opacity-40 ${role === 'client' ? 'hud-ear-r' : 'hud-ear-m'}`}
            >
              <i className="hud-led" />
              {me?.ready ? tr('Prêt ✓', 'Ready ✓') : tr('Je suis prêt', 'I am ready')}
            </button>
            {role !== 'client' && (
              <button
                type="button"
                tabIndex={-1}
                data-nav-default
                onClick={() => (without ? setGoWithout(true) : send({ type: 'launch', id: ME, keepRandom: randomLocked }))}
                className={`hud-ear-r font-bold ${canGo ? '' : 'is-off'}`}
              >
                {tr('Lancer ▸', 'Launch ▸')}
              </button>
            )}
          </div>
        </>
      }
    >
      <div className="lb-split">
        <HudScroll className="lb-col" inner="lb-left">
        {lobby.lastError && <p className="text-sm text-red-400">{errors()[lobby.lastError]}</p>}
        {netError && <p className="text-sm text-red-400">{netError}</p>}

        <div className="rp-title">{frozen ? tr('Règles de la partie', 'Game rules') : tr('Réglages (hôte)', 'Settings (host)')}</div>
        {frozen && (
          <p className="text-xs text-slate-400">
            {tr('Fixées au premier lancement : elles ne changent que par un vote en jeu (Paramètres > Partie). Ceux qui rejoignent les reçoivent d’office.', 'Set at the first launch: they only change through an in-game vote (Settings > Game). Players who join get them automatically.')}
          </p>
        )}
        <RegionPicker value={lobby.region ?? 'kanto'} canEdit={role !== 'client' && !frozen && lobby.required.length === 0} onPick={pickRegion} />
        {regionBlock && <p className="text-sm text-red-400">{regionBlock}</p>}
        <DsWarning random={effective} onDone={refreshCap} />
        <RulesPanel region={lobby.region} value={lobby.settings} onChange={set} coop readOnly={role === 'client' || frozen} modeLocked={frozen} randomLocked={randomLocked} others={startedGame ? undefined : lobby.players.filter((p) => p.id !== ME)} />
        <details className="lb-log">
          <summary>{tr('Messages (prêts pour le réseau)', 'Messages (network-ready)')}</summary>
          <pre className="mt-1 whitespace-pre-wrap">{log.map((m) => JSON.stringify(m)).join('\n')}</pre>
        </details>
        </HudScroll>
        <HudScroll className="lb-col" inner="lb-right">
          <section className="rp-card lb-card">
            <h4>
              {tr('Joueurs', 'Players')}
              <em>{lobby.players.length} / {lobby.capacity}</em>
            </h4>
            <div className="lb-list">
              {lobby.players.map((p) => (
                <div key={p.id} className={`lb-row ${p.id === ME ? 'is-me' : ''} ${p.ready ? 'is-ok' : ''}`}>
                  <span className="lb-name">{p.name}</span>
                  {p.id === lobby.hostId && <span className="lb-role">{tr('Hôte', 'Host')}</span>}
                  {partner(lobby.players, p, (q) => q.id) && <span className="lb-role" title={tr('Deux joueurs sur le même PC', 'Two players on the same PC')}>Duo</span>}
                  <span className={`lb-st ${p.ready ? 'is-ok' : ''}`}>
                    <i />
                    {p.ready ? tr('Prêt', 'Ready') : tr('En attente', 'Waiting')}
                  </span>
                  {role === 'host' && p.id !== lobby.hostId && (
                    <button type="button" tabIndex={-1} onClick={() => setKickAsk(p.id)} className="lb-kick">
                      {tr('Exclure', 'Kick')}
                    </button>
                  )}
                  {lobby.settings.teams && (
                    <div className="lb-teams">
                      <span className="flex gap-1">
                        {[1, 2, 3, 4].map((t) => {
                          const mine = p.id === ME || role !== 'client'
                          const on = p.team === t
                          return (
                            <button
                              key={t}
                              type="button"
                              tabIndex={-1}
                              disabled={!mine}
                              aria-pressed={on}
                              title={tr(`Équipe ${TEAM_NAMES[t]}`, `Team ${TEAM_NAMES[t]}`)}
                              onClick={(e) => { e.currentTarget.blur(); send({ type: 'team', id: ME, target: p.id, team: on ? 0 : t }) }}
                              className={`lb-team ${mine ? '' : 'cursor-default'}`}
                              style={{ background: TEAM_COLORS[t] }}
                            >
                              {t}
                            </button>
                          )
                        })}
                      </span>
                    </div>
                  )}
                </div>
              ))}
              {missing.map((n) => (
                <div key={n} className="lb-row is-miss">
                  <span className="lb-name">{n}</span>
                  <span className="lb-st is-miss">
                    <i />
                    {tr('Manquant', 'Missing')}
                  </span>
                </div>
              ))}
              {arriving.map((n) => (
                <div key={n} className="lb-row is-miss">
                  <span className="lb-name">{n}</span>
                  <span className="lb-role">Duo</span>
                  <span className="lb-st is-miss">
                    <i />
                    {tr('Arrive…', 'Joining…')}
                  </span>
                </div>
              ))}
              {lobby.players.length + missing.length + arriving.length < lobby.capacity && <div className="lb-row is-free">+ {tr('Place libre', 'Free slot')}</div>}
            </div>
            {lobby.settings.teams && (
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                {tr('Clique une couleur pour choisir ton équipe (2 joueurs max). Sans choix, tu es placé au lancement.', 'Click a color to choose your team (2 players max). If you do not choose, you are placed at launch.')}
                {role !== 'client' && (
                  <button type="button" tabIndex={-1} className={chip(false)} onClick={(e) => { e.currentTarget.blur(); send({ type: 'shuffle-teams', id: ME, seed: (Math.random() * 2 ** 31) | 0 }) }}>
                    {tr('🎲 Équipes au hasard', '🎲 Random teams')}
                  </button>
                )}
              </div>
            )}
            {missing.length > 0 && (
              <p className="text-sm text-amber-300">
                {tr(
                  `Absent(s) : ${missing.join(', ')}. Tu peux lancer sans eux : ils reprendront où ils en étaient en revenant (en rouvrant la sauvegarde ou sur invitation).`,
                  `Absent: ${missing.join(', ')}. You can launch without them: they will pick up where they left off when they come back (by reopening the save or on invitation).`
                )}
              </p>
            )}
            <div className="flex flex-wrap gap-2">
              {role !== 'demo' ? null : !fake ? (
                <button type="button" tabIndex={-1} className={chip(false)} onClick={() => send({ type: 'join', id: FAKE, name: tr('Faux joueur', 'Fake player') })}>
                  {tr('+ Ajouter un faux joueur', '+ Add a fake player')}
                </button>
              ) : (
                <>
                  <button type="button" tabIndex={-1} className={chip(fake.ready)} onClick={() => send({ type: 'ready', id: FAKE, ready: !fake.ready })}>
                    {tr('Faux joueur : ', 'Fake player: ')}{fake.ready ? tr('prêt', 'ready') : tr('pas prêt', 'not ready')}
                  </button>
                  <button type="button" tabIndex={-1} className={chip(false)} onClick={() => send({ type: 'leave', id: FAKE })}>
                    {tr('Retirer le faux joueur', 'Remove the fake player')}
                  </button>
                </>
              )}
            </div>
          </section>

          {role !== 'demo' && (
            <section className="rp-card lb-card lb-invite">
              <h4>
                {tr('Inviter un ami', 'Invite a friend')}
                {friendsToInvite.length > 0 && <span className="lb-badge">{friendsToInvite.length}</span>}
              </h4>
              {friendsToInvite.length === 0 && <p className="rp-help">{tr('Aucun ami à inviter pour l’instant.', 'No friends to invite yet.')}</p>}
              {friendsToInvite.map((n) => {
                const on = !!getFriends()?.isOnline(n)
                return (
                  <div key={n} className="lb-friend">
                    <i className={`lb-dot ${on ? 'is-on' : ''}`} />
                    <div className="min-w-0">
                      <div className="lb-name truncate">{n}</div>
                      <div className="lb-dim">{on ? tr('en ligne', 'online') : tr('hors ligne', 'offline')}</div>
                    </div>
                    <button type="button" tabIndex={-1} onClick={() => void invite(n)} className="lb-go">
                      {tr('Inviter ▸', 'Invite ▸')}
                    </button>
                  </div>
                )
              })}
              {invitedMsg && <p className="rp-help">{invitedMsg}</p>}
            </section>
          )}
        </HudScroll>
      </div>
      {goWithout && (
        <Popup
          title={tr('Lancer sans tout le monde ?', 'Launch without everyone?')}
          text={tr(
            `${missing.join(', ')} n’${missing.length > 1 ? 'sont' : 'est'} pas là. La partie démarre quand même ; en revenant, ${missing.length > 1 ? 'ils reprendront' : 'il reprendra'} où ${missing.length > 1 ? 'ils en étaient' : 'il en était'}.`,
            `${missing.join(', ')} ${missing.length > 1 ? 'are' : 'is'} not here. The game starts anyway; when they come back, they will pick up where they left off.`
          )}
          confirmLabel={tr('Lancer', 'Launch')}
          cancelLabel={tr('Attendre', 'Wait')}
          onCancel={() => setGoWithout(false)}
          onConfirm={() => {
            setGoWithout(false)
            send({ type: 'launch', id: ME, force: true, keepRandom: randomLocked })
          }}
        />
      )}

      {popup}
    </Shell>
  )
}
