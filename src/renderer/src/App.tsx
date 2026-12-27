import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { getLangState, subscribeLang } from './settings/langStore'
import Launcher from './Launcher'
import GameView from './game/GameView'
import LobbyScreen from './coop/LobbyScreen'
import type { CoopLaunch } from './game/GameView'
import { REGIONS, type Region } from '@shared/game'
import { canPlayRegion } from '@shared/romKinds'
import { genBlock, genCap } from '@shared/randomizer/gens'
import { addPlayer, markStarted, newMulti, onlyStarted, sameRegion, setHost, type MultiSave } from '@shared/coop/multiSave'
import { DEFAULT_START, teamMap, type LobbyState } from '@shared/coop/lobby'
import { fromLobby, soloRoom, teamsOf, type GameRoomState } from '@shared/coop/gameRoom'
import { dismissInvite, getTransport, useNet } from './net/session'
import { normalizeUsername } from '@shared/coop/netProtocol'
import { getGameRoom, leaveRoom, probeRoom, startRoom } from './net/gameRoomService'
import JoinGameScreen from './coop/JoinGameScreen'
import JoinSavePicker from './coop/JoinSavePicker'
import { startAutoNetwork } from './net/autoConnect'
import { loadPrivacy } from './settings/privacyStore'
import { NEW_SLOT } from './SlotPicker'
import InviteBanner from './coop/InviteBanner'
import RomWelcome from './RomWelcome'
import FirstRunWizard, { isSetupDone } from './FirstRunWizard'
import RomsWelcome, { isRomsAsked } from './RomsWelcome'
import FpsCounter from './game/FpsCounter'
import type { RomEntry } from '@shared/rom'
import { DEV_MOVE_KEYS, toggleDevMove } from './dev/devMove'
import { tr } from '@shared/lang/tr'
import Popup from './Popup'
import { getTwin } from './twin/twinState'
import { twinBoot } from './twin/twinBoot'

let twinOpened = false // la partie du mode 2J scindé ne s'ouvre qu'une fois par page

// Message d'une demande refusée, sans l'en-tête technique qu'Electron ajoute devant.
const cleanError = (e: unknown): string => (e instanceof Error ? e.message : String(e)).replace(/^Error invoking remote method '[^']*': (?:Error: )?/, '')

export default function App() {
  useSyncExternalStore(subscribeLang, getLangState) // change de langue : tout l'écran se redessine
  const [playing, setPlaying] = useState(false)
  const [gameKey, setGameKey] = useState(0) // change = le jeu repart de zéro (Recommencer)
  const [lobbyOpen, setLobbyOpen] = useState(false)
  const [coop, setCoop] = useState<CoopLaunch | null>(null)
  const [username, setUsername] = useState('')
  // Sauvegardes multi + paramètres du salon ouvert (sauvegarde, invitation à rejoindre, amis à inviter).
  const [multi, setMultiState] = useState<MultiSave[]>([])
  const multiRef = useRef<MultiSave[]>([])
  const [room, setRoom] = useState<{ multi?: MultiSave; join?: string; invite?: string[] } | null>(null)
  // Rejoindre une partie déjà en cours ; quitFor = hôte à rejoindre après avoir quitté (et sauvegardé) ma partie.
  const [joining, setJoining] = useState<{ host: string; groupId: string } | null>(null)
  const [quitFor, setQuitFor] = useState<string | null>(null)
  // Invitation dans une partie inconnue : choix de la sauvegarde avec laquelle j'y vais (undefined = pas encore choisi).
  const [pickFor, setPickFor] = useState<string | null>(null)
  const pendingSlot = useRef<string | null | undefined>(undefined)
  const takeSlot = (): string | null => {
    const s = pendingSlot.current ?? null
    pendingSlot.current = undefined
    return s
  }
  const setMulti = (list: MultiSave[]): void => {
    multiRef.current = list
    setMultiState(list)
    void window.api.setMulti(list)
  }
  const upsert = (m: MultiSave): void => setMulti([...multiRef.current.filter((x) => x.id !== m.id), m])
  // ROM : demandée au premier lancement, puis seulement si le fichier retenu a disparu ou changé.
  // Mode 2J scindé : cette page ouvre directement sa partie, sans lanceur ni écran de premier lancement.
  const [twin] = useState(twinBoot)
  const [twinError, setTwinError] = useState<string | null>(null)
  const [twinWait, setTwinWait] = useState(twin !== null)
  const [romGate, setRomGate] = useState<'checking' | 'done' | RomEntry[]>(twin ? 'done' : 'checking')
  // Premier lancement : assistant (ROM, contrôles, graphismes, nom en ligne, personnage, interface).
  const [setup, setSetup] = useState(() => twin !== null || isSetupDone())
  // Version 0.7 : Émeraude et Blanc 2 demandées une fois à ceux qui jouaient déjà, si elles manquent (les nouveaux les choisissent dans l'assistant).
  const [romsAsked, setRomsAsked] = useState(() => twin !== null || isRomsAsked())
  useEffect(() => {
    if (!twin || twinOpened) return
    twinOpened = true
    const { slot, region, rules } = twin.start
    void (async () => {
      if (rules) await window.api.setRun(rules)
      const st = await window.api.selectSlot(slot, region)
      if (slot && st.slotId !== slot) throw new Error(tr('Cette sauvegarde est introuvable.', 'This save is missing.'))
      setPlaying(true)
      setTwinWait(false)
    })().catch((e) => setTwinError(cleanError(e)))
  }, [twin])
  useEffect(() => {
    if (twin) return
    window.api
      .romEntries()
      .then((list) => {
        const usable = Object.fromEntries(list.filter((e) => e.status === 'ok').map((e) => [e.region, true]))
        setRomGate(REGIONS.some((r) => canPlayRegion(usable, r.id)) ? 'done' : list) // il faut au moins une région jouable
      })
      .catch(() => setRomGate('done'))
  }, [twin])
  useEffect(() => {
    // salons jamais lancés restés d'une fermeture brutale (ou d'une ancienne version) : effacés
    void window.api.getMulti().then((l) => {
      const kept = onlyStarted(l)
      if (kept.length !== l.length) return setMulti(kept)
      multiRef.current = l
      setMultiState(l)
    })
  }, [])

  // Menu développeur : F9 l'ouvre dans sa propre fenêtre (on peut jouer en même temps). Absent de la version des joueurs.
  useEffect(() => {
    if (!import.meta.env.DEV) return
    const onKey = (e: KeyboardEvent): void => {
      const move = DEV_MOVE_KEYS[e.key] // F6 : course x4, F7 : traverser tout
      if (move && !e.repeat) toggleDevMove(move)
      if (e.key !== 'F9') return
      e.preventDefault()
      window.api.openDevWindow()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  // Petite fenêtre pour le lanceur ; taille / plein écran choisis dans les réglages seulement pour le jeu.
  useEffect(() => {
    if (!twinWait) void window.api.setWindowMode(playing ? 'game' : 'launcher')
  }, [playing, twinWait])

  // Le nom en ligne est figé une fois créé ; le nom de dresseur se choisit dans le jeu (discours du Prof.).
  // En ligne sans rien demander : le nom est créé au premier lancement, la connexion se refait toute seule.
  const net = useNet()
  // après l'assistant seulement : sinon un nom au hasard serait créé avant que le joueur choisisse le sien
  useEffect(() => (setup && loadPrivacy().autoNet ? startAutoNetwork() : undefined), [setup]) // coupable : Réglages > Réseau
  useEffect(() => {
    if (net.username) setUsername(net.username)
  }, [net.username])

  // Partie en cours : la sauvegarde multi retient les nouveaux venus, l'hôte actuel et les règles.
  useEffect(() => {
    const r = getGameRoom()
    if (!coop || !r) return
    return r.onChange((_p, n) => {
      const m = multiRef.current.find((x) => x.id === n.groupId)
      if (!m) return
      let next = n.members.reduce((acc, name) => addPlayer(acc, name), m)
      if (n.host) next = setHost(next, n.host)
      next = { ...next, started: true, settings: n.settings }
      if (JSON.stringify(next) !== JSON.stringify(m)) upsert(next)
    })
  }, [coop])

  // En pleine partie, un membre qui rouvre cette même sauvegarde m'invite à son salon : il va nous rejoindre, rien à afficher.
  useEffect(() => {
    const g = playing ? getGameRoom()?.state?.groupId : undefined
    if (g) for (const h of net.invites) if (net.saves[h] === g) dismissInvite(h)
  }, [playing, net.invites, net.saves])

  // Active l'emplacement choisi (ou crée une nouvelle partie) avant d'entrer dans le jeu.
  async function launch(slot: string, region: Region): Promise<void> {
    await window.api.selectSlot(slot === NEW_SLOT ? null : slot, region)
    setPlaying(true)
  }
  // Active la sauvegarde locale liée à une partie multi ; si elle n'existe plus ou pas encore, repart d'une nouvelle histoire.
  async function activateSlot(m: MultiSave): Promise<MultiSave> {
    const slots = await window.api.listSlots()
    if (m.slotId && slots.some((s) => s.id === m.slotId)) {
      await window.api.selectSlot(m.slotId)
      return m
    }
    const st = await window.api.selectSlot(null, m.region ?? 'kanto')
    const next = { ...m, slotId: st.slotId }
    upsert(next)
    return next
  }
  async function openMulti(m: MultiSave): Promise<void> {
    // Déjà lancée : peut-être en cours chez un autre membre -> on la rejoint directement.
    const t = getTransport()
    if (m.started && t) {
      const h = await probeRoom(t, m.id, [...m.players, m.hostName], username)
      if (h) return setJoining({ host: h, groupId: m.id })
    }
    const ready = await activateSlot(m)
    setRoom({ multi: ready })
    setLobbyOpen(true)
  }
  // Ma sauvegarde pour une partie de cette région : celle choisie si elle est de la même région, sinon une nouvelle histoire.
  async function slotForRegion(region: Region): Promise<string> {
    const wanted = takeSlot()
    const same = wanted && (await window.api.listSlots()).some((s) => s.id === wanted && sameRegion(s.region, region))
    return (await window.api.selectSlot(same ? wanted : null, region)).slotId
  }
  // Raison de ne pas entrer (ROM de la région absente chez moi), ou null.
  async function regionRefusal(region: Region): Promise<string | null> {
    if (REGIONS.some((r) => r.id === region) && canPlayRegion(await window.api.listRoms(), region)) return null
    if (region === 'johto')
      return tr('Cette partie se joue à Johto : il te faut la ROM HeartGold (bouton ROM du lanceur).', 'This game takes place in Johto: you need the HeartGold ROM (ROM button in the launcher).')
    if (region === 'unys')
      return tr('Cette partie se joue à Unys : il te faut la ROM Blanc 2 (bouton ROM du lanceur).', 'This game takes place in Unova: you need the White 2 ROM (ROM button in the launcher).')
    if (region === 'sinnoh')
      return tr('Cette partie se joue à Sinnoh : il te faut la ROM Platine (bouton ROM du lanceur).', 'This game takes place in Sinnoh: you need the Platinum ROM (ROM button in the launcher).')
    return region === 'hoenn'
      ? tr('Cette partie se joue à Hoenn : il te faut la ROM Émeraude (bouton ROM du lanceur).', 'This game takes place in Hoenn: you need the Emerald ROM (ROM button in the launcher).')
      : tr('Cette partie se joue à Kanto : il te faut la ROM Rouge Feu ou Vert Feuille (bouton ROM du lanceur).', 'This game takes place in Kanto: you need the FireRed or LeafGreen ROM (ROM button in the launcher).')
  }
  async function createRoom(region: Region, invite?: string): Promise<void> {
    const st = await window.api.selectSlot(null, region)
    const m = newMulti(crypto.randomUUID(), st.slotId, username, new Date(), region)
    upsert(m)
    setRoom({ multi: m, invite: invite ? [invite] : [] })
    setLobbyOpen(true)
  }
  function joinInvite(host: string): void {
    if (playing) return setQuitFor(host) // le jeu propose d'abord de sauvegarder
    openJoin(host)
  }
  function openJoin(host: string): void {
    const group = net.inGame[host] ?? net.saves[host]
    if (!(group && multiRef.current.some((m) => m.id === group)) && pendingSlot.current === undefined) return setPickFor(host)
    const g = net.inGame[host]
    if (g) {
      dismissInvite(host)
      return setJoining({ host, groupId: g })
    }
    setRoom({ join: host })
    setLobbyOpen(true)
  }
  // Recommencer la run (solo ou multi) : nouvel emplacement, mêmes règles, graine gardée ou remplacée.
  // En multi, la sauvegarde du groupe pointe vers la nouvelle histoire et on reste dans la partie (keepRun : la graine choisie n'est pas écrasée).
  async function restartRun(seed: number | null): Promise<void> {
    const st = await window.api.getSaveStatus()
    const run = await window.api.getRun()
    const rnd = st.introDone ? st.random : run.random
    await window.api.setRun({ random: rnd ? { ...rnd, seed: seed ?? rnd.seed } : null })
    const next = await window.api.selectSlot(null, st.region)
    const m = multiRef.current.find((x) => x.slotId === st.slotId)
    if (m) upsert({ ...m, slotId: next.slotId, lastPlayedAt: new Date().toISOString() })
    if (coop) setCoop({ ...coop, keepRun: true })
    setGameKey((k) => k + 1)
  }
  // 2J scindé : quitter ma partie ferme aussi l'autre (partie 1), ou ma moitié d'écran (partie 2). Non = on continue.
  function exitGame(): void {
    if (!getTwin()) return leaveGame()
    void window.api.twinLeave().then((ok) => (ok ? leaveGame() : setQuitFor(null)))
  }
  function leaveGame(): void {
    leaveRoom()
    setCoop(null)
    setPlaying(false)
    if (quitFor) {
      const h = quitFor
      setQuitFor(null)
      openJoin(h)
    }
  }
  // Rejoindre en cours : ma sauvegarde de ce groupe (ou une nouvelle histoire), avec ses membres et ses règles.
  const prepareJoin = useCallback(async (s: GameRoomState): Promise<string | null> => {
    const region = s.region ?? 'kanto'
    const no = (await regionRefusal(region)) ?? genBlock(s.settings.random, genCap(await window.api.listRoms(), (await window.api.getDsRom()).status === 'ok'))
    if (no) return no
    const known = multiRef.current.find((m) => m.id === s.groupId)
    const base = known ? await activateSlot(known) : newMulti(s.groupId, await slotForRegion(region), s.host, new Date(), region)
    const withAll = s.members.reduce((acc, n) => addPlayer(acc, n), setHost(base, s.host))
    upsert({ ...withAll, started: true, settings: s.settings, lastPlayedAt: new Date().toISOString() })
    return null
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const enterJoined = useCallback((s: GameRoomState): void => {
    setJoining(null)
    setCoop({ me: username, players: s.players.map((p) => p.name), start: s.start, settings: s.settings, teams: s.settings.teams ? teamsOf(s) : undefined, late: true })
    setPlaying(true)
  }, [username])
  // Inviter en pleine partie ; une partie solo devient coop (sa sauvegarde devient une sauvegarde multi).
  async function inviteInGame(name: string): Promise<string> {
    const t = getTransport()
    if (!t) return tr('Pas connecté en ligne.', 'Not connected online.')
    let r = getGameRoom()
    if (!r?.state) {
      const st = await window.api.getSaveStatus()
      const settings = { ...(await window.api.getRun()), random: st.random }
      const old = multiRef.current.find((x) => x.slotId === st.slotId)
      const m: MultiSave = { ...(old ?? newMulti(crypto.randomUUID(), st.slotId, username)), region: st.region, hostName: username, started: true, lastPlayedAt: new Date().toISOString(), settings }
      upsert(m)
      r = startRoom(t, username)
      r.host({ ...soloRoom(username, m.id, settings, DEFAULT_START, st.region), members: m.players, banned: m.banned })
      setCoop({ me: username, players: [username], start: DEFAULT_START, settings, keepRun: true })
    }
    if (!r.state) return tr('Pas de partie en cours.', 'No game in progress.')
    r.act({ type: 'invite', by: username, name })
    // pas hôte : l'hôte doit avoir accepté l'invitation avant que l'ami frappe à sa porte
    if (r.role !== 'host' && !(await invitedByHost(name))) return tr(`${r.state.host} (hôte) ne répond pas.`, `${r.state.host} (host) is not responding.`)
    const s = getGameRoom()?.state ?? r.state
    const ok = await t.send(name, { type: 'lobby-invite', groupId: s.groupId, ...(s.host !== username ? { host: s.host } : {}) })
    return ok ? tr(`Invitation envoyée à ${name}.`, `Invitation sent to ${name}.`) : tr(`${name} n’est pas joignable.`, `${name} can’t be reached.`)
  }
  function invitedByHost(name: string): Promise<boolean> {
    const n = normalizeUsername(name)
    const ok = (): boolean => !!getGameRoom()?.state?.invited.includes(n) || !!getGameRoom()?.state?.members.includes(n)
    if (ok()) return Promise.resolve(true)
    return new Promise((done) => {
      const r = getGameRoom()
      let off: (() => void) | undefined
      const timer = setTimeout(() => { off?.(); done(ok()) }, 4000)
      off = r?.onChange(() => {
        if (!ok()) return
        clearTimeout(timer)
        off?.()
        done(true)
      })
    })
  }
  // Invité : première fois dans ce groupe -> nouvelle histoire à moi, retenue dans mes sauvegardes multi.
  async function guestGroup(state: LobbyState, host: string): Promise<string | null> {
    if (!state.groupId) return null
    const region = state.region ?? 'kanto'
    const no = await regionRefusal(region)
    if (no) return no
    const known = multiRef.current.find((m) => m.id === state.groupId)
    if (known) {
      upsert(setHost(await activateSlot(known), host))
      return null
    }
    upsert({ ...newMulti(state.groupId, await slotForRegion(region), host, new Date(), region), players: [host, username.toLowerCase()] })
    return null
  }
  // Région changée dans le salon (partie jamais lancée) : ma sauvegarde du groupe repart en nouvelle histoire dans cette région.
  async function changeRegion(groupId: string, region: Region): Promise<string | null> {
    const no = await regionRefusal(region)
    if (no) return no
    const m = multiRef.current.find((x) => x.id === groupId)
    if (!m || m.started || (m.region ?? 'kanto') === region) return null
    const st = await window.api.selectSlot(null, region)
    upsert({ ...m, slotId: st.slotId, region })
    return null
  }
  function kicked(groupId: string): void {
    setMulti(multiRef.current.map((m) => (m.id === groupId ? { ...m, kicked: true } : m)))
  }

  if (twinError) return <Popup title={tr('Partie pas ouverte', 'Game not opened')} text={twinError} onConfirm={() => void window.api.twinLeave().then(() => { setTwinError(null); setTwinWait(false) })} />
  if (twinWait) return <div className="h-full w-full bg-slate-900" />
  if (!setup) return <FirstRunWizard onDone={() => { setSetup(true); setRomGate('done'); setRomsAsked(true) }} />
  if (romGate === 'checking') return <div className="h-full w-full bg-slate-900" />
  if (romGate !== 'done') return <RomWelcome broken={romGate} onDone={() => setRomGate('done')} />
  if (!romsAsked) return <RomsWelcome onDone={() => setRomsAsked(true)} />
  if (playing) {
    return (
      <>
        <GameView
          key={gameKey}
          coop={coop}
          onRestart={restartRun}
          onExit={exitGame}
          quitFor={quitFor ? tr(`pour rejoindre ${quitFor}`, `to join ${quitFor}`) : null}
          onCancelQuitFor={() => setQuitFor(null)}
          onInvite={net.status === 'online' ? inviteInGame : undefined}
        />
        {getTwin()?.part !== 1 && <InviteBanner inGame onJoin={joinInvite} />}
        <FpsCounter />
      </>
    )
  }
  if (pickFor) {
    return (
      <JoinSavePicker
        host={pickFor}
        multi={multi}
        onPick={(slot) => {
          const h = pickFor
          pendingSlot.current = slot
          setPickFor(null)
          openJoin(h)
        }}
        onBack={() => {
          pendingSlot.current = undefined
          setPickFor(null)
        }}
      />
    )
  }
  if (joining) {
    const known = multi.find((m) => m.id === joining.groupId)
    return (
      <JoinGameScreen
        host={joining.host}
        groupId={joining.groupId}
        me={username}
        prepare={prepareJoin}
        onReady={enterJoined}
        onRetry={known && (() => {
          leaveRoom()
          setJoining(null)
          void openMulti(known)
        })}
        onBack={() => {
          leaveRoom()
          pendingSlot.current = undefined
          setJoining(null)
        }}
      />
    )
  }
  if (lobbyOpen) {
    return (
      <LobbyScreen
        playerName={username}
        multi={room?.multi}
        join={room?.join}
        autoInvite={room?.invite}
        onMulti={upsert}
        onGuestGroup={guestGroup}
        onKicked={kicked}
        onRegion={changeRegion}
        onRunning={(h, groupId) => {
          dismissInvite(h)
          setLobbyOpen(false)
          setRoom(null)
          setJoining({ host: h, groupId })
        }}
        onBack={() => { pendingSlot.current = undefined; setLobbyOpen(false); setRoom(null); setMulti(onlyStarted(multiRef.current)) }}
        onLaunch={(lobby, me) => {
          const g = lobby && multiRef.current.find((m) => m.id === lobby.groupId)
          if (g && lobby) upsert({ ...markStarted(g, lobby.players.map((p) => p.name)), settings: lobby.settings })
          // partie en cours : arrivées, départs, pause et changement d'hôte (gameRoomService)
          const t = getTransport()
          if (lobby && me && t && lobby.groupId) {
            const r = startRoom(t, me)
            if (lobby.hostId === me) r.host(fromLobby(lobby))
            else r.follow(fromLobby(lobby))
          }
          setRoom(null)
          // en ligne : on garde réglages, joueurs et départ commun pour GameView ; démo locale : partie normale
          setCoop(lobby && me ? { me, players: lobby.players.map((p) => p.id), start: lobby.start, settings: lobby.settings, teams: lobby.settings.teams ? teamMap(lobby) : undefined } : null)
          setLobbyOpen(false)
          setPlaying(true)
        }}
      />
    )
  }

  return (
    <>
    <InviteBanner onJoin={joinInvite} />
    <Launcher
      username={username}
      onLaunch={launch}
      multi={multi}
      onOpenMulti={(m) => void openMulti(m)}
      onCreateRoom={(r, f) => void createRoom(r, f)}
      onJoinInvite={joinInvite}
      onDeleteMulti={(id) => setMulti(multiRef.current.filter((m) => m.id !== id))}
    />
    </>
  )
}
