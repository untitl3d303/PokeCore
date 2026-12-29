import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { getLangState, subscribeLang } from './settings/langStore'
import Launcher from './Launcher'
import GameView from './game/GameView'
import LobbyScreen from './coop/LobbyScreen'
import type { CoopLaunch } from './game/GameView'
import { REGIONS, type Region } from '@shared/game'
import { canPlayRegion } from '@shared/romKinds'
import { genBlock, genCap } from '@shared/randomizer/gens'
import { dsCaps } from './settings/DsWarning'
import { addPlayer, findMulti, markStarted, mergeSlots, newMulti, onlyStarted, sameRegion, saveIds, setHost, startedWith, type MultiSave } from '@shared/coop/multiSave'
import { DEFAULT_START, teamMap, type LobbyState } from '@shared/coop/lobby'
import { fromLobby, resumeRoom, soloRoom, teamsOf, type GameRoomState } from '@shared/coop/gameRoom'
import { idsOf, knows, withIds } from '@shared/coop/gameIds'
import { dismissInvite, getMate, getSnapshot, getTransport, noteInvite, useNet } from './net/session'
import type { MateOrder } from './net/mateLink'
import { normalizeUsername } from '@shared/coop/netProtocol'
import type { GameRules } from '@shared/rules'
import { findRoom, getGameRoom, leaveRoom, startRoom, type GameRoom } from './net/gameRoomService'
import OpeningScreen from './coop/OpeningScreen'
import { ChoiceDialog } from './game/CoopSessionLayer'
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
import { openMate, twinGroup } from './twin/mate'
import TwinArena, { joinArenaHere } from './twin/TwinArena'
import ArenaInviteBanner from './arena/ArenaInviteBanner'
import { leaveArena } from './net/arenaService'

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
  const [roomKey, setRoomKey] = useState(0) // change = un autre salon
  const [room, setRoom] = useState<{ multi?: MultiSave; join?: string; invite?: string[] } | null>(null)
  // Rejoindre une partie déjà en cours ; quitFor = hôte à rejoindre après avoir quitté (et sauvegardé) ma partie.
  // save = ma sauvegarde de cette partie (absente = première fois) ; tries = recherches déjà faites
  const [joining, setJoining] = useState<{ host: string; groupId: string; save?: string; tries?: number } | null>(null)
  const joinSave = useRef<string | undefined>(undefined)
  joinSave.current = joining?.save
  const [opening, setOpening] = useState<MultiSave | null>(null) // partie déjà commencée qu'on rouvre
  const openRun = useRef(0) // change = l'ouverture précédente est abandonnée
  const activeSlot = useRef('') // emplacement joué en multi : retrouve son entrée, même réunie avec une autre
  const callAfter = useRef<string | null>(null) // ami à inviter une fois entré
  const [multiError, setMultiError] = useState<string | null>(null)
  const [resumeAsk, setResumeAsk] = useState<{ save: MultiSave; friend: string; region: Region } | null>(null)
  const [arenaOpen, setArenaOpen] = useState(false) // 2J scindé, « Ensemble » : l'Arène à deux, depuis le salon commun
  const [quitFor, setQuitFor] = useState<string | null>(null)
  // Invitation dans une partie inconnue : choix de la sauvegarde avec laquelle j'y vais (undefined = pas encore choisi).
  const [pickFor, setPickFor] = useState<string | null>(null)
  const pendingSlot = useRef<string | null | undefined>(undefined)
  const takeSlot = (): string | null => {
    const s = pendingSlot.current ?? null
    pendingSlot.current = undefined
    return s
  }
  const setMulti = (raw: MultiSave[]): void => {
    const list = mergeSlots(raw)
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
      twinSlot.current = st.slotId
      if (twin.link) await twinTogether()
      else setPlaying(true)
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
    if (twin?.link) return // « Ensemble » : lues dans twinTogether, avant d'ouvrir le salon commun
    // salons jamais lancés restés d'une fermeture brutale (ou d'une ancienne version) : effacés
    void window.api.getMulti().then((l) => {
      const kept = mergeSlots(onlyStarted(l))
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
  // « Ensemble » : après le lien avec l'autre moitié, qui fixe mon nom
  const [named, setNamed] = useState(!twin?.link)
  useEffect(() => (setup && named && loadPrivacy().autoNet ? startAutoNetwork() : undefined), [setup, named]) // coupable : Réglages > Réseau
  useEffect(() => {
    if (net.username) setUsername(net.username)
  }, [net.username])

  // Partie en cours : la sauvegarde multi retient les nouveaux venus, l'hôte actuel et les règles.
  useEffect(() => {
    const r = getGameRoom()
    if (!coop || !r) return
    return r.onChange((_p, n) => {
      const m = multiRef.current.find((x) => x.slotId === activeSlot.current && saveIds(x).some((id) => knows(n, id))) ?? findMulti(multiRef.current, n.groupId)
      if (!m) return
      let next = n.members.reduce((acc, name) => addPlayer(acc, name), m)
      if (n.host) next = setHost(next, n.host)
      const { was } = withIds({ groupId: next.id, was: next.was }, idsOf(n))
      next = { ...next, started: true, settings: n.settings, ...(was?.length ? { was } : {}), ...(n.rulesRev ? { rulesRev: n.rulesRev } : {}), ...(n.settings.teams && n.lastTeams ? { teams: n.lastTeams } : {}) }
      if (JSON.stringify(next) !== JSON.stringify(m)) upsert(next)
    })
  }, [coop])

  // En pleine partie, un membre qui rouvre cette même sauvegarde m'invite : on va se retrouver tout seuls, rien à afficher.
  useEffect(() => {
    const s = playing ? getGameRoom()?.state : undefined
    if (s) for (const h of net.invites) if ([net.saves[h], net.inGame[h], ...(net.ids[h] ?? [])].some((id) => id && knows(s, id))) dismissInvite(h)
  }, [playing, net.invites, net.saves, net.inGame, net.ids])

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
  // Partie multi déjà commencée : pas de salon. Quelqu'un y joue -> je le rejoins ; sinon j'entre, et les autres
  // arrivent quand ils veulent (deux qui ouvrent en même temps se retrouvent tout seuls, gameRoomService).
  async function openMulti(m: MultiSave, tries = 0, friend = ''): Promise<void> {
    const run = ++openRun.current
    setRoom(null)
    setLobbyOpen(false)
    setOpening(m)
    try {
      const t = getTransport()
      if (!t) throw new Error(tr('Pas connecté en ligne.', 'Not connected online.'))
      const here = tries < 2 ? await findRoom(t, saveIds(m), [...m.players, m.hostName, ...(friend ? [friend] : [])], username) : null
      if (run !== openRun.current) return
      if (here) setJoining({ ...here, save: m.id, tries: tries + 1 })
      else if (!(await enterFirst(t, m, run))) return
      setOpening(null)
    } catch (e) {
      if (run !== openRun.current) return
      setOpening(null)
      callAfter.current = null
      setMultiError(cleanError(e))
      void backOut(() => undefined)
    }
  }
  // Personne n'y joue : j'entre avec ma sauvegarde, et les autres sont prévenus. Faux = ouverture abandonnée.
  async function enterFirst(t: NonNullable<ReturnType<typeof getTransport>>, m: MultiSave, run: number): Promise<boolean> {
    const region = m.region ?? 'kanto'
    const no = (await regionRefusal(region)) ?? (m.settings ? await gensRefusal(m.settings.random) : null)
    if (no) throw new Error(no)
    if (run !== openRun.current) return false
    const ready = await activateSlot(ownSlot(m, region))
    if (run !== openRun.current) return false
    const settings = m.settings ?? (await savedRules()) // entrée d'une ancienne version
    upsert({ ...ready, started: true, hostName: normalizeUsername(username), settings, lastPlayedAt: new Date().toISOString() })
    const r = startRoom(t, username, getMate()?.mate)
    const save = enterAs(r, ready.slotId) ?? ready
    const s = resumeRoom(username, save, settings, DEFAULT_START)
    r.host(s)
    setCoop({ me: username, players: [username], start: s.start, settings, teams: settings.teams ? teamsOf(s) : undefined })
    setPlaying(true)
    callAfter.current = null // déjà membre : prévenu comme les autres
    for (const n of s.members) if (n !== s.host && !s.banned.includes(n)) void t.send(n, { type: 'lobby-invite', groupId: s.groupId, ids: s.was })
    return true
  }
  // La sauvegarde jouée sur cet emplacement : la partie apprend sous quels noms je la connais, et les règles votées.
  function enterAs(r: GameRoom, slotId: string): MultiSave | undefined {
    activeSlot.current = slotId
    const save = multiRef.current.find((m) => m.slotId === slotId && m.started)
    if (save) r.bring(saveIds(save), save.rulesRev, save.settings)
    return save
  }
  function callFriend(): void {
    const n = callAfter.current
    callAfter.current = null
    if (n && !getGameRoom()?.state?.players.some((p) => p.name === normalizeUsername(n))) void inviteInGame(n)
  }
  // Règles de la partie ouverte ; son Random est figé dans la sauvegarde (en attente avant la fin du discours du Prof.).
  async function savedRules(): Promise<GameRules> {
    const st = await window.api.getSaveStatus()
    const run = await window.api.getRun()
    return { ...run, random: st.introDone ? st.random : run.random }
  }
  async function gensRefusal(random: GameRules['random']): Promise<string | null> {
    return genBlock(random, genCap(await window.api.listRoms(), ...dsCaps(await window.api.getDsRom())))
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
  async function createRoom(region: Region, invite?: string, fresh = false): Promise<void> {
    // Inviter un ami avec qui une partie est commencée : la reprendre, au lieu d'en ouvrir une autre à côté.
    const old = invite && !fresh ? startedWith(multiRef.current, invite)[0] : undefined
    if (invite && old) return setResumeAsk({ save: old, friend: invite, region })
    const st = await window.api.selectSlot(null, region)
    const m = newMulti(crypto.randomUUID(), st.slotId, username, new Date(), region)
    upsert(m)
    setRoom({ multi: m, invite: invite ? [invite] : [] })
    setLobbyOpen(true)
  }
  // ---- 2J scindé, « Ensemble »
  const twinSlot = useRef('') // emplacement de cette moitié
  async function twinTogether(): Promise<void> {
    const link = await openMate()
    setUsername(link.me)
    link.onOrder = (o) => followRef.current(o)
    setNamed(true)
    if (!(await link.ready())) throw new Error(tr('L’autre partie ne répond pas.', 'The other game is not responding.'))
    multiRef.current = await window.api.getMulti()
    await twinHome()
  }
  // Salon commun des deux moitiés : la partie 1 l'ouvre, la partie 2 y entre.
  async function twinHome(): Promise<void> {
    const link = getMate()
    if (!link?.mate || !twin) return
    const st = await window.api.selectSlot(twinSlot.current, twin.start.region)
    setMulti(onlyStarted(multiRef.current))
    setJoining(null)
    leaveArena()
    setArenaOpen(false)
    if (twin.part === 0) {
      const m = twinGroup(multiRef.current, st.slotId, link.me, link.mate, st.region)
      upsert(m)
      setRoom({ multi: m, invite: [link.mate] })
    } else {
      pendingSlot.current = st.slotId
      setRoom({ join: link.mate })
    }
    setRoomKey((k) => k + 1)
    setLobbyOpen(true)
  }
  // Parti chez un ami sans y rester : les deux moitiés se retrouvent dans leur salon.
  function goHome(): boolean {
    const mate = getMate()
    if (!getTwin()?.link || !mate?.mate) return false
    mate.order({ type: 'home' })
    void twinHome()
    return true
  }
  // Sauvegarde d'un groupe déjà connu : dans le duo, celle choisie au lancement, même si le groupe en retenait une autre.
  const ownSlot = (m: MultiSave, region: Region): MultiSave => (twin?.link && getTwin() && sameRegion(twin.start.region, region) ? { ...m, slotId: twinSlot.current } : m)
  // Quitter un écran d'avant-partie : le duo revient à son salon ; « Chacun sa partie » ferme l'écran partagé ; sinon, le lanceur.
  async function backOut(toLauncher: () => void): Promise<void> {
    if (goHome() || (getTwin() && !(await window.api.twinLeave()))) return
    toLauncher()
  }
  // L'autre moitié part chez quelqu'un, ou revient : je la suis (en jeu, ma partie propose d'abord de sauvegarder).
  function follow(o: MateOrder): void {
    if (o.type === 'home') return void twinHome()
    if (o.type === 'arena') return openArena(o.host, false)
    noteInvite(o)
    if (playing) return setQuitFor(o.host)
    openJoin(o.host, false)
  }
  // L'Arène, les deux moitiés ensemble : chez un ami (host), ou la nôtre ('' = la partie 1 pourra l'ouvrir).
  function openArena(host: string, lead = true): void {
    if (lead) getMate()?.order({ type: 'arena', host })
    setLobbyOpen(false)
    setRoom(null)
    setArenaOpen(true)
    if (host) void joinArenaHere(host)
  }
  const followRef = useRef(follow)
  followRef.current = follow
  function joinInvite(host: string): void {
    if (playing) return setQuitFor(host) // le jeu propose d'abord de sauvegarder
    openJoin(host)
  }
  function openJoin(host: string, lead = true): void {
    const { inGame, saves, ids } = getSnapshot()
    const group = inGame[host] ?? saves[host]
    const save = [group, ...(ids[host] ?? [])].map((id) => (id ? findMulti(multiRef.current, id) : undefined)).find((m) => m)
    const mate = getMate()
    if (mate?.mate) {
      // le duo part ensemble, chacun avec la sauvegarde qu'il joue
      if (lead) mate.order({ type: 'join', host, groupId: inGame[host], save: saves[host], ids: ids[host] })
      pendingSlot.current = twinSlot.current
    }
    // une partie que j'ai déjà : j'y vais avec ma sauvegarde, sans rien demander
    if (save?.started && !save.kicked) {
      pendingSlot.current = undefined
      dismissInvite(host)
      return void openMulti(save, 0, host)
    }
    if (!save && pendingSlot.current === undefined) return setPickFor(host)
    const g = inGame[host]
    if (g) {
      dismissInvite(host)
      setLobbyOpen(false)
      return setJoining({ host, groupId: g })
    }
    setRoom({ join: host })
    setRoomKey((k) => k + 1)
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
    if (m) activeSlot.current = next.slotId
    if (coop) setCoop({ ...coop, keepRun: true })
    setGameKey((k) => k + 1)
  }
  // 2J scindé : quitter ma partie ferme aussi l'autre (partie 1), ou ma moitié d'écran (partie 2). Non = on continue.
  function exitGame(): void {
    if (!getTwin() || quitFor) return leaveGame() // vers la partie d'un ami : l'écran reste partagé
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
    const no = (await regionRefusal(region)) ?? (await gensRefusal(s.settings.random))
    if (no) return no
    const known = multiRef.current.find((m) => m.id === joinSave.current) ?? idsOf(s).map((id) => findMulti(multiRef.current, id)).find((m) => m)
    const base = known ? await activateSlot(ownSlot(known, region)) : newMulti(s.groupId, await slotForRegion(region), s.host, new Date(), region)
    const withAll = s.members.reduce((acc, n) => addPlayer(acc, n), setHost(base, s.host))
    upsert({ ...withAll, started: true, settings: s.settings, lastPlayedAt: new Date().toISOString() })
    const r = getGameRoom()
    if (r) enterAs(r, withAll.slotId)
    return null
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const enterJoined = useCallback((s: GameRoomState): void => {
    setJoining(null)
    setCoop({ me: username, players: s.players.map((p) => p.name), start: s.start, settings: s.settings, teams: s.settings.teams ? teamsOf(s) : undefined, late: true })
    setPlaying(true)
    callFriend()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [username])
  // Inviter en pleine partie ; une partie solo devient coop (sa sauvegarde devient une sauvegarde multi).
  async function inviteInGame(name: string): Promise<string> {
    const t = getTransport()
    if (!t) return tr('Pas connecté en ligne.', 'Not connected online.')
    let r = getGameRoom()
    if (!r?.state) {
      const st = await window.api.getSaveStatus()
      const old = multiRef.current.find((x) => x.slotId === st.slotId)
      const now = await savedRules()
      const settings = { ...now, random: old?.settings?.random ?? now.random } // celui du groupe s'il existe (le mien peut être tiré à mon nom)
      const m: MultiSave = { ...(old ?? newMulti(crypto.randomUUID(), st.slotId, username)), region: st.region, hostName: username, started: true, lastPlayedAt: new Date().toISOString(), settings }
      upsert(m)
      activeSlot.current = st.slotId
      r = startRoom(t, username, getMate()?.mate)
      r.bring(saveIds(m), m.rulesRev, settings)
      r.host({ ...soloRoom(username, m.id, settings, DEFAULT_START, st.region), members: m.players, banned: m.banned, ...(m.was ? { was: m.was } : {}), ...(m.rulesRev ? { rulesRev: m.rulesRev } : {}) })
      setCoop({ me: username, players: [username], start: DEFAULT_START, settings, keepRun: true })
    }
    if (!r.state) return tr('Pas de partie en cours.', 'No game in progress.')
    r.act({ type: 'invite', by: username, name })
    // l'hôte (invisible pour les joueurs) doit avoir accepté l'invitation avant que l'ami frappe à sa porte
    if (r.role !== 'host' && !(await invitedByHost(name))) return tr('La partie ne répond pas : réessaie dans un instant.', 'The game is not responding: try again in a moment.')
    const s = getGameRoom()?.state ?? r.state
    const ok = await t.send(name, { type: 'lobby-invite', groupId: s.groupId, ids: s.was, ...(s.host !== username ? { host: s.host } : {}) })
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
    const known = findMulti(multiRef.current, state.groupId)
    if (known) {
      // 2J scindé : la sauvegarde choisie au lancement, même si ce groupe en retenait une autre
      upsert(setHost(await activateSlot(ownSlot(known, region)), host))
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
        <InviteBanner inGame onJoin={joinInvite} />
        <FpsCounter />
      </>
    )
  }
  if (opening) {
    return (
      <OpeningScreen
        names={opening.players.filter((n) => n !== username.toLowerCase())}
        onBack={() => {
          openRun.current++
          callAfter.current = null
          setOpening(null)
          void backOut(() => undefined)
        }}
      />
    )
  }
  if (pickFor) {
    return (
      <JoinSavePicker
        host={pickFor}
        me={username.toLowerCase()}
        multi={multi}
        onPick={(slot) => {
          const h = pickFor
          pendingSlot.current = slot
          setPickFor(null)
          openJoin(h)
        }}
        onBack={() => {
          pendingSlot.current = undefined
          void backOut(() => setPickFor(null))
        }}
      />
    )
  }
  if (joining) {
    const known = joining.save ? multi.find((m) => m.id === joining.save) : findMulti(multi, joining.groupId)
    return (
      <JoinGameScreen
        host={joining.host}
        groupId={joining.groupId}
        me={username}
        ids={known?.started ? saveIds(known) : undefined}
        prepare={prepareJoin}
        onReady={enterJoined}
        onRetry={known?.started ? () => {
          leaveRoom()
          setJoining(null)
          void openMulti(known, joining.tries ?? 1)
        } : undefined}
        onBack={() => {
          leaveRoom()
          callAfter.current = null
          pendingSlot.current = undefined
          void backOut(() => setJoining(null))
        }}
      />
    )
  }
  if (arenaOpen) return <TwinArena onJoin={openArena} onBack={() => goHome()} />
  if (lobbyOpen) {
    const pair = getTwin()?.link === true
    const home = pair && (!room?.join || room.join === getMate()?.mate) // salon des deux moitiés, pas celui d'un ami
    return (
      <>
      {home && <InviteBanner onJoin={joinInvite} />}
      {home && <ArenaInviteBanner onOpenTab={() => undefined} onJoin={openArena} />}
      <LobbyScreen
        key={roomKey}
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
          setJoining({ host: h, groupId, save: findMulti(multiRef.current, groupId)?.id })
        }}
        confirmBack={home || (getTwin() && !pair) ? () => window.api.twinLeave() : undefined}
        onArena={home ? () => openArena('') : undefined}
        onBack={() => {
          pendingSlot.current = undefined
          setMulti(onlyStarted(multiRef.current))
          if (!home && goHome()) return
          setLobbyOpen(false)
          setRoom(null)
        }}
        onLaunch={(lobby, me) => {
          const g = lobby && findMulti(multiRef.current, lobby.groupId)
          if (g && lobby) upsert({ ...markStarted(g, lobby.players.map((p) => p.name)), settings: lobby.settings })
          // partie en cours : arrivées, départs, pause et changement d'hôte (gameRoomService)
          const t = getTransport()
          if (lobby && me && t && lobby.groupId) {
            const r = startRoom(t, me, getMate()?.mate)
            if (lobby.hostId === me) r.host(fromLobby(lobby))
            else r.follow(fromLobby(lobby))
            // venu avec la sauvegarde d'une partie déjà commencée : c'est la même partie
            if (g) enterAs(r, g.slotId)
          }
          setRoom(null)
          // en ligne : on garde réglages, joueurs et départ commun pour GameView ; démo locale : partie normale
          setCoop(lobby && me ? { me, players: lobby.players.map((p) => p.id), start: lobby.start, settings: lobby.settings, teams: lobby.settings.teams ? teamMap(lobby) : undefined } : null)
          setLobbyOpen(false)
          setPlaying(true)
        }}
      />
      </>
    )
  }

  return (
    <>
    <InviteBanner onJoin={joinInvite} />
    {multiError && <Popup title={tr('Partie pas ouverte', 'Game not opened')} text={multiError} onConfirm={() => setMultiError(null)} />}
    {resumeAsk && (
      <ChoiceDialog
        title={tr(`Reprendre avec ${resumeAsk.friend} ?`, `Resume with ${resumeAsk.friend}?`)}
        text={tr(
          `Vous avez déjà une partie ensemble (${REGIONS.find((r) => r.id === (resumeAsk.save.region ?? 'kanto'))?.name}, avec ${resumeAsk.save.players.filter((n) => n !== username.toLowerCase()).join(', ')}).`,
          `You already have a game together (${REGIONS.find((r) => r.id === (resumeAsk.save.region ?? 'kanto'))?.name}, with ${resumeAsk.save.players.filter((n) => n !== username.toLowerCase()).join(', ')}).`
        )}
        onBack={() => setResumeAsk(null)}
        choices={[
          { label: tr('Annuler', 'Cancel'), onClick: () => setResumeAsk(null) },
          { label: tr('Nouvelle partie', 'New game'), onClick: () => { setResumeAsk(null); void createRoom(resumeAsk.region, resumeAsk.friend, true) } },
          { label: tr('Reprendre', 'Resume'), main: true, onClick: () => { setResumeAsk(null); callAfter.current = resumeAsk.friend; void openMulti(resumeAsk.save) } }
        ]}
      />
    )}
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
